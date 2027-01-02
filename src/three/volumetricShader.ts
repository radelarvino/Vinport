import * as THREE from 'three';

/**
 * Custom GLSL volumetric light shaft shader simulating atmospheric god-ray scattering
 * with Fresnel soft edge fade, vertical attenuation, and drifting dust-band modulation.
 */
export function createVolumetricBeamMaterial(
  colorHex: number,
  opacity: number,
  fresnelPower = 2.6
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uFresnelPower: { value: fresnelPower },
      uPulse: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFresnelPower;
      uniform float uPulse;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Soft edge falloff so beam cones never exhibit hard geometry edges
        float facing = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float edgeFade = pow(facing, uFresnelPower);

        // Smooth top-and-bottom volumetric attenuation along cylinder height
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.08, vUv.y);

        // Streaming volumetric streaks & atmospheric dust density ripples
        float streak1 = noise(vec2(vUv.x * 14.0 + sin(uTime * 0.12) * 0.8, vUv.y * 2.2 - uTime * 0.24));
        float streak2 = noise(vec2(vUv.x * 26.0 + 3.1 - cos(uTime * 0.09) * 0.6, vUv.y * 4.5 - uTime * 0.38));
        float wave = 0.88 + 0.12 * sin(vUv.y * 8.0 - uTime * 1.4);
        float density = (0.58 + 0.36 * streak1 + 0.22 * streak2) * wave;

        float alpha = edgeFade * verticalFade * density * uOpacity * (1.0 + uPulse * 0.85);
        gl_FragColor = vec4(uColor * (1.08 + density * 0.4 + uPulse * 0.48), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/**
 * Atmospheric vertical gradient sky dome shader matched smoothly to fog & theme mode.
 */
export function createSkyDomeMaterial(
  topColor: number,
  horizonColor: number,
  glowColor: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color(topColor) },
      uHorizonColor: { value: new THREE.Color(horizonColor) },
      uGlowColor: { value: new THREE.Color(glowColor) },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGlowColor;
      uniform float uTime;
      varying vec3 vWorldDir;

      void main() {
        float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
        float horizonBand = pow(1.0 - abs(vWorldDir.y), 4.2);
        vec3 base = mix(uHorizonColor, uTopColor, smoothstep(0.45, 0.98, h));
        float aurora = 0.5 + 0.5 * sin(vWorldDir.x * 3.2 + uTime * 0.15) * cos(vWorldDir.z * 2.7 - uTime * 0.12);
        vec3 finalCol = base + uGlowColor * horizonBand * (0.28 + 0.14 * aurora);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/**
 * Radial contact glow / grounding ring beneath the central tesseract sculpture.
 */
export function createRadialGlowDiscMaterial(colorHex: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        float d = length(vUv - vec2(0.5)) * 2.0;
        float core = exp(-d * d * 4.5);
        float ring = smoothstep(0.68, 0.72, d) * smoothstep(0.77, 0.73, d);
        float pulse = 0.85 + 0.15 * sin(uTime * 1.8 - d * 6.0);
        float alpha = (core * 0.72 + ring * 0.45 * pulse) * uOpacity * (1.0 - smoothstep(0.88, 1.0, d));
        gl_FragColor = vec4(uColor * (1.0 + ring * 0.6), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}
