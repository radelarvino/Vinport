import * as THREE from 'three';

type Vec4 = [number, number, number, number];

// 16 vertices of a 4D hypercube (tesseract)
const VERTICES_4D: Vec4[] = Array.from({ length: 16 }, (_, i) => [
  i & 1 ? 1 : -1,
  i & 2 ? 1 : -1,
  i & 4 ? 1 : -1,
  i & 8 ? 1 : -1,
]);

// 32 edges connecting vertices differing in exactly 1 bit
const EDGES_4D: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let j = i + 1; j < 16; j++) {
    const diff = i ^ j;
    if (diff !== 0 && (diff & (diff - 1)) === 0) {
      EDGES_4D.push([i, j]);
    }
  }
}

export interface TesseractInstanceConfig {
  basePos: THREE.Vector3;
  amp: THREE.Vector3;
  freq: THREE.Vector3;
  phase: number;
  scale: number;
  rotSpeed: Vec4;
  colorA: THREE.Color;
  colorB: THREE.Color;
}

// Pre-allocated scratch math helpers (zero GC allocations inside render loop)
const _up = new THREE.Vector3(0, 1, 0);
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _col = new THREE.Color();

function project4DVertex(
  v: Vec4,
  axw: number,
  ayw: number,
  azw: number,
  axz: number,
  out: THREE.Vector3
): number {
  let [x, y, z, w] = v;

  const cxw = Math.cos(axw);
  const sxw = Math.sin(axw);
  [x, w] = [x * cxw - w * sxw, x * sxw + w * cxw];

  const cyw = Math.cos(ayw);
  const syw = Math.sin(ayw);
  [y, w] = [y * cyw - w * syw, y * syw + w * cyw];

  const czw = Math.cos(azw);
  const szw = Math.sin(azw);
  [z, w] = [z * czw - w * szw, z * szw + w * czw];

  const cxz = Math.cos(axz);
  const sxz = Math.sin(axz);
  [x, z] = [x * cxz - z * sxz, x * sxz + z * cxz];

  const d4 = 3.4;
  const wScale = d4 / (d4 - w);
  out.set(x * wScale, y * wScale, z * wScale);
  return Math.max(0, Math.min(1, (w + 1.8) / 3.6));
}

export interface InstancedTesseractField {
  group: THREE.Group;
  edgeMesh: THREE.InstancedMesh;
  nodeMesh: THREE.InstancedMesh;
  update: (time: number, isDark: boolean) => void;
  setPalette: (cyan: number, gold: number, ice: number, rose: number, isDark: boolean) => void;
  dispose: () => void;
}

/**
 * Builds an entire fleet of floating, rotating 4D tesseracts rendered via ONLY 2 InstancedMesh
 * draw calls (edges + vertex nodes) with HDR emissive colors for selective bloom.
 */
export function createInstancedTesseractField(
  configs: TesseractInstanceConfig[]
): InstancedTesseractField {
  const group = new THREE.Group();
  const totalTesseracts = configs.length;
  const totalEdges = totalTesseracts * EDGES_4D.length;
  const totalNodes = totalTesseracts * VERTICES_4D.length;

  const edgeGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 6, 1);
  const nodeGeo = new THREE.IcosahedronGeometry(0.056, 1);

  // HDR un-tonemapped MeshBasicMaterial with per-instance color so selective UnrealBloomPass glows cleanly
  const edgeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0.92,
  });
  const nodeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });

  const edgeMesh = new THREE.InstancedMesh(edgeGeo, edgeMat, totalEdges);
  const nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, totalNodes);
  edgeMesh.frustumCulled = false;
  nodeMesh.frustumCulled = false;
  edgeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nodeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  group.add(edgeMesh, nodeMesh);

  // Pre-allocated projected vertices buffer (16 per tesseract reused per loop)
  const projectedPts: THREE.Vector3[] = Array.from({ length: 16 }, () => new THREE.Vector3());
  const projectedDepths = new Float32Array(16);

  const setPalette = (cyan: number, gold: number, ice: number, rose: number, isDark: boolean) => {
    const boost = isDark ? 0.95 : 0.78;
    const pairs: [number, number][] = [
      [cyan, gold],
      [gold, cyan],
      [ice, rose],
      [cyan, rose],
      [rose, gold],
      [ice, cyan],
    ];
    configs.forEach((cfg, idx) => {
      const [a, b] = pairs[idx % pairs.length];
      cfg.colorA.setHex(a).multiplyScalar(boost);
      cfg.colorB.setHex(b).multiplyScalar(boost * 0.9);
    });
    edgeMat.opacity = isDark ? 0.76 : 0.65;
  };

  const update = (time: number, isDark: boolean) => {
    let edgeIdx = 0;
    let nodeIdx = 0;

    for (let t = 0; t < totalTesseracts; t++) {
      const cfg = configs[t];
      const cx =
        cfg.basePos.x +
        Math.sin(time * cfg.freq.x + cfg.phase) * cfg.amp.x +
        Math.cos(time * cfg.freq.x * 0.53 + cfg.phase * 1.4) * (cfg.amp.x * 0.25);
      const cy =
        cfg.basePos.y +
        Math.cos(time * cfg.freq.y + cfg.phase * 0.8) * cfg.amp.y +
        Math.sin(time * cfg.freq.y * 0.61 + cfg.phase) * (cfg.amp.y * 0.2);
      const cz = cfg.basePos.z + Math.sin(time * cfg.freq.z + cfg.phase * 1.3) * cfg.amp.z;

      const axw = time * cfg.rotSpeed[0] + cfg.phase;
      const ayw = time * cfg.rotSpeed[1] + cfg.phase * 0.7;
      const azw = time * cfg.rotSpeed[2] + cfg.phase * 1.2;
      const axz = time * cfg.rotSpeed[3] + cfg.phase * 0.5;

      for (let v = 0; v < 16; v++) {
        const depth = project4DVertex(VERTICES_4D[v], axw, ayw, azw, axz, projectedPts[v]);
        projectedPts[v].multiplyScalar(cfg.scale);
        projectedPts[v].x += cx;
        projectedPts[v].y += cy;
        projectedPts[v].z += cz;
        projectedDepths[v] = depth;

        const nodeScale = cfg.scale * (0.62 + depth * 0.68);
        _scale.setScalar(nodeScale);
        _quat.identity();
        _mat.compose(projectedPts[v], _quat, _scale);
        nodeMesh.setMatrixAt(nodeIdx, _mat);

        _col.copy(cfg.colorB).lerp(cfg.colorA, depth);
        if (isDark) _col.multiplyScalar(0.85 + depth * 0.55);
        nodeMesh.setColorAt(nodeIdx, _col);
        nodeIdx++;
      }

      for (let e = 0; e < EDGES_4D.length; e++) {
        const [a, b] = EDGES_4D[e];
        _pA.copy(projectedPts[a]);
        _pB.copy(projectedPts[b]);
        _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
        _dir.subVectors(_pB, _pA);
        const len = _dir.length() || 0.001;
        _dir.divideScalar(len);

        _quat.setFromUnitVectors(_up, _dir);
        const avgDepth = (projectedDepths[a] + projectedDepths[b]) * 0.5;
        const thickness = cfg.scale * (0.48 + avgDepth * 0.55);
        _scale.set(thickness, len, thickness);
        _mat.compose(_mid, _quat, _scale);
        edgeMesh.setMatrixAt(edgeIdx, _mat);

        _col.copy(cfg.colorB).lerp(cfg.colorA, avgDepth);
        if (isDark) _col.multiplyScalar(0.55 + avgDepth * 0.72);
        edgeMesh.setColorAt(edgeIdx, _col);
        edgeIdx++;
      }
    }

    edgeMesh.instanceMatrix.needsUpdate = true;
    nodeMesh.instanceMatrix.needsUpdate = true;
    if (edgeMesh.instanceColor) edgeMesh.instanceColor.needsUpdate = true;
    if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
  };

  const dispose = () => {
    edgeGeo.dispose();
    nodeGeo.dispose();
    edgeMat.dispose();
    nodeMat.dispose();
  };

  return { group, edgeMesh, nodeMesh, update, setPalette, dispose };
}
