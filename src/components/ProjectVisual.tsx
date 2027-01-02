interface ProjectVisualProps {
  projectId: string;
  featured?: boolean;
}

export function ProjectVisual({ projectId, featured = false }: ProjectVisualProps) {
  const heightClass = featured ? 'h-56 sm:h-72' : 'h-44 sm:h-48';

  if (projectId === 'vinport') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(100,219,226,0.22), transparent 52%), radial-gradient(circle at 80% 24%, rgba(230,173,74,0.18), transparent 55%), linear-gradient(145deg, #060914 0%, #0e1426 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          <circle cx="190" cy="100" r="68" stroke="#E6AD4A" strokeOpacity="0.48" strokeWidth="1.4" strokeDasharray="10 6" />
          <circle cx="190" cy="100" r="48" stroke="#64DBE2" strokeOpacity="0.62" strokeWidth="1.5" strokeDasharray="14 6" />
          <polygon points="190,46 238,73 238,127 190,154 142,127 142,73" stroke="#64DBE2" strokeOpacity="0.72" strokeWidth="1.6" />
          <polygon points="190,68 219,84 219,116 190,132 161,116 161,84" stroke="#E6AD4A" strokeOpacity="0.82" strokeWidth="1.5" />
          <line x1="190" y1="46" x2="190" y2="68" stroke="#F1EFE9" strokeOpacity="0.45" strokeWidth="1.2" />
          <line x1="238" y1="73" x2="219" y2="84" stroke="#F1EFE9" strokeOpacity="0.45" strokeWidth="1.2" />
          <line x1="238" y1="127" x2="219" y2="116" stroke="#F1EFE9" strokeOpacity="0.45" strokeWidth="1.2" />
          <line x1="190" y1="154" x2="190" y2="132" stroke="#F1EFE9" strokeOpacity="0.45" strokeWidth="1.2" />
          <line x1="142" y1="127" x2="161" y2="116" stroke="#F1EFE9" strokeOpacity="0.45" strokeWidth="1.2" />
          <line x1="142" y1="73" x2="161" y2="84" stroke="#F1EFE9" strokeOpacity="0.45" strokeWidth="1.2" />
          <polygon points="190,114 176,90 204,90" stroke="#F4D18B" strokeWidth="1.6" fill="rgba(100,219,226,0.28)" />
          <circle cx="190" cy="100" r="6" fill="#F1EFE9" fillOpacity="0.92" />
        </svg>
      </div>
    );
  }

  if (projectId === 'undangan-instant') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-5`}
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(92,225,230,0.22), transparent 55%), radial-gradient(circle at 82% 82%, rgba(255,95,162,0.2), transparent 55%), linear-gradient(145deg, #070C2B 0%, #111A52 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 460 230" className="w-full h-full max-w-[460px]" fill="none">
          {/* Template picker left column */}
          <rect x="20" y="22" width="110" height="186" rx="10" fill="#151F5C" fillOpacity="0.88" stroke="#EEF0FA" strokeOpacity="0.16" />
          <rect x="34" y="38" width="52" height="7" rx="3.5" fill="#5CE1E6" fillOpacity="0.85" />
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x="34"
              y={58 + i * 44}
              width="82"
              height="34"
              rx="6"
              fill={i === 0 ? '#0A1240' : '#0E1647'}
              stroke={i === 0 ? '#5CE1E6' : '#EEF0FA'}
              strokeOpacity={i === 0 ? 0.85 : 0.14}
            />
          ))}
          {/* Live invitation editor preview */}
          <rect x="148" y="22" width="184" height="186" rx="10" fill="#0B1342" stroke="#EEF0FA" strokeOpacity="0.18" />
          <path d="M192 174 V96 C192 66 288 66 288 96 V174 Z" fill="#151F5C" stroke="#5CE1E6" strokeOpacity="0.6" strokeWidth="1.5" />
          <rect x="218" y="96" width="44" height="6" rx="3" fill="#5CE1E6" fillOpacity="0.85" />
          <rect x="206" y="112" width="68" height="9" rx="3" fill="#EEF0FA" fillOpacity="0.9" />
          <rect x="218" y="128" width="44" height="6" rx="3" fill="#FF5FA2" fillOpacity="0.7" />
          <rect x="214" y="144" width="52" height="18" rx="5" fill="#5CE1E6" />
          {/* Published mobile preview */}
          <rect x="348" y="38" width="92" height="154" rx="14" fill="#0D164A" stroke="#FF5FA2" strokeOpacity="0.7" strokeWidth="1.5" />
          <rect x="376" y="46" width="36" height="4" rx="2" fill="#EEF0FA" fillOpacity="0.3" />
          <rect x="364" y="68" width="60" height="50" rx="6" fill="#151F5C" />
          <rect x="374" y="82" width="40" height="6" rx="3" fill="#5CE1E6" fillOpacity="0.75" />
          <rect x="364" y="130" width="60" height="16" rx="4" fill="#151F5C" />
          <rect x="364" y="156" width="60" height="20" rx="5" fill="#FF5FA2" fillOpacity="0.85" />
        </svg>
      </div>
    );
  }

  if (projectId === 'photobox') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 75% 25%, rgba(255,95,162,0.22), transparent 58%), radial-gradient(circle at 20% 80%, rgba(92,225,230,0.2), transparent 58%), linear-gradient(145deg, #090E33 0%, #151F5C 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          {/* Photo strip 4 poses */}
          <rect x="64" y="18" width="96" height="164" rx="8" fill="#EEF0FA" fillOpacity="0.94" transform="rotate(-6 112 100)" />
          {[0, 1, 2].map((i) => (
            <rect
              key={i}
              x="76"
              y={30 + i * 44}
              width="72"
              height="36"
              rx="4"
              fill={i === 1 ? '#151F5C' : '#0A1240'}
              transform="rotate(-6 112 100)"
            />
          ))}
          <circle cx="96" cy="48" r="7" fill="#5CE1E6" fillOpacity="0.7" transform="rotate(-6 112 100)" />
          <circle cx="122" cy="92" r="7" fill="#FF5FA2" fillOpacity="0.75" transform="rotate(-6 112 100)" />
          {/* Editor & frame picker panel */}
          <rect x="190" y="28" width="144" height="144" rx="10" fill="#0B1342" stroke="#5CE1E6" strokeOpacity="0.55" />
          <rect x="208" y="46" width="108" height="60" rx="6" fill="#151F5C" stroke="#EEF0FA" strokeOpacity="0.16" />
          <circle cx="262" cy="76" r="16" stroke="#5CE1E6" strokeWidth="2" />
          <circle cx="262" cy="76" r="6" fill="#FF5FA2" />
          {[0, 1, 2, 3].map((i) => (
            <rect
              key={i}
              x={208 + i * 28}
              y="120"
              width="22"
              height="16"
              rx="4"
              fill={i === 2 ? '#5CE1E6' : '#151F5C'}
            />
          ))}
          <rect x="208" y="146" width="108" height="14" rx="5" fill="#FF5FA2" fillOpacity="0.82" />
        </svg>
      </div>
    );
  }

  if (projectId === 'finsight') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 20% 25%, rgba(92,225,230,0.22), transparent 56%), radial-gradient(circle at 85% 75%, rgba(120,137,240,0.24), transparent 58%), linear-gradient(145deg, #070C2B 0%, #121C58 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          <rect x="24" y="22" width="332" height="156" rx="10" fill="#0C1444" stroke="#EEF0FA" strokeOpacity="0.16" />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x={42 + i * 102} y="38" width="90" height="36" rx="6" fill="#151F5C" stroke="#EEF0FA" strokeOpacity="0.12" />
              <rect x={54 + i * 102} y="49" width="36" height="5" rx="2.5" fill={i === 0 ? '#5CE1E6' : i === 1 ? '#EEF0FA' : '#FF5FA2'} fillOpacity="0.8" />
              <rect x={54 + i * 102} y="60" width="54" height="5" rx="2.5" fill="#EEF0FA" fillOpacity="0.28" />
            </g>
          ))}
          {/* Bar + area curve */}
          <rect x="42" y="88" width="296" height="76" rx="6" fill="#10194E" />
          {[32, 48, 40, 62, 54, 72, 66, 82].map((h, i) => (
            <rect
              key={i}
              x={60 + i * 33}
              y={154 - h * 0.65}
              width="18"
              height={h * 0.65}
              rx="3"
              fill={i >= 5 ? '#5CE1E6' : '#6C7CF0'}
              fillOpacity={0.35 + i * 0.08}
            />
          ))}
          <path d="M69 132 L102 122 L135 128 L168 110 L201 116 L234 102 L267 108 L300 94" stroke="#FF5FA2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  if (projectId === 'vincode-qr-generator') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 80% 25%, rgba(92,225,230,0.22), transparent 56%), radial-gradient(circle at 18% 82%, rgba(255,95,162,0.18), transparent 56%), linear-gradient(145deg, #090E33 0%, #151F5C 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          {/* QR Card */}
          <rect x="74" y="34" width="132" height="132" rx="14" fill="#EEF0FA" />
          {/* Finder corners */}
          <rect x="90" y="50" width="30" height="30" rx="4" stroke="#0A1240" strokeWidth="6" />
          <rect x="99" y="59" width="12" height="12" rx="2" fill="#0A1240" />
          <rect x="160" y="50" width="30" height="30" rx="4" stroke="#0A1240" strokeWidth="6" />
          <rect x="169" y="59" width="12" height="12" rx="2" fill="#0A1240" />
          <rect x="90" y="120" width="30" height="30" rx="4" stroke="#0A1240" strokeWidth="6" />
          <rect x="99" y="129" width="12" height="12" rx="2" fill="#0A1240" />
          {/* Data modules */}
          <rect x="132" y="56" width="14" height="14" rx="2" fill="#0A1240" />
          <rect x="132" y="88" width="14" height="14" rx="2" fill="#0A1240" />
          <rect x="158" y="96" width="14" height="14" rx="2" fill="#0A1240" />
          <rect x="132" y="118" width="14" height="14" rx="2" fill="#0A1240" />
          <rect x="160" y="128" width="28" height="20" rx="3" fill="#0A1240" />
          {/* Scan line accent */}
          <line x1="62" y1="100" x2="218" y2="100" stroke="#5CE1E6" strokeWidth="2.5" strokeLinecap="round" />
          {/* Control panel */}
          <rect x="234" y="42" width="90" height="116" rx="10" fill="#151F5C" stroke="#5CE1E6" strokeOpacity="0.4" />
          <rect x="248" y="60" width="62" height="10" rx="5" fill="#5CE1E6" fillOpacity="0.82" />
          <rect x="248" y="82" width="62" height="10" rx="5" fill="#0A1240" />
          <rect x="248" y="104" width="62" height="10" rx="5" fill="#0A1240" />
          <rect x="248" y="128" width="62" height="14" rx="5" fill="#FF5FA2" fillOpacity="0.8" />
        </svg>
      </div>
    );
  }

  if (projectId === 'wedding-invitation') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 25% 20%, rgba(255,95,162,0.2), transparent 55%), radial-gradient(circle at 75% 80%, rgba(92,225,230,0.2), transparent 55%), linear-gradient(145deg, #070C2B 0%, #141E5A 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          <rect x="34" y="20" width="218" height="160" rx="10" fill="#151F5C" stroke="#EEF0FA" strokeOpacity="0.18" />
          <path d="M84 156 V96 C84 62 202 62 202 96 V156 Z" fill="#0A1240" stroke="#5CE1E6" strokeOpacity="0.6" strokeWidth="1.5" />
          <rect x="116" y="96" width="54" height="6" rx="3" fill="#5CE1E6" fillOpacity="0.85" />
          <rect x="104" y="112" width="78" height="8" rx="3" fill="#EEF0FA" fillOpacity="0.88" />
          <rect x="118" y="130" width="50" height="16" rx="5" fill="#5CE1E6" />
          <rect x="268" y="34" width="84" height="132" rx="12" fill="#0B1342" stroke="#FF5FA2" strokeOpacity="0.68" strokeWidth="1.5" />
          <rect x="280" y="54" width="60" height="18" rx="4" fill="#151F5C" />
          <rect x="280" y="80" width="60" height="18" rx="4" fill="#151F5C" />
          <rect x="280" y="106" width="60" height="22" rx="4" fill="#151F5C" />
          <rect x="280" y="136" width="60" height="16" rx="4" fill="#FF5FA2" fillOpacity="0.85" />
        </svg>
      </div>
    );
  }

  if (projectId === 'administration-employee') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 22% 75%, rgba(92,225,230,0.2), transparent 56%), linear-gradient(145deg, #080E33 0%, #151F5C 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          {/* Employee ID badge with QR */}
          <rect x="44" y="24" width="110" height="152" rx="10" fill="#151F5C" stroke="#5CE1E6" strokeOpacity="0.65" />
          <circle cx="99" cy="60" r="18" fill="#0A1240" stroke="#5CE1E6" strokeOpacity="0.6" />
          <rect x="68" y="88" width="62" height="7" rx="3" fill="#EEF0FA" fillOpacity="0.85" />
          <rect x="76" y="102" width="46" height="5" rx="2.5" fill="#5CE1E6" fillOpacity="0.65" />
          <rect x="78" y="120" width="42" height="42" rx="4" fill="#EEF0FA" />
          <rect x="85" y="127" width="11" height="11" fill="#0A1240" />
          <rect x="102" y="127" width="11" height="11" fill="#0A1240" />
          <rect x="85" y="144" width="28" height="11" fill="#0A1240" />
          {/* Attendance & payroll table */}
          <rect x="174" y="28" width="164" height="144" rx="10" fill="#0B1342" stroke="#EEF0FA" strokeOpacity="0.18" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <rect x="190" y={46 + i * 28} width="64" height="8" rx="4" fill="#EEF0FA" fillOpacity={0.35 + (i === 0 ? 0.45 : 0)} />
              <rect x="270" y={46 + i * 28} width="52" height="8" rx="4" fill={i % 2 === 0 ? '#5CE1E6' : '#FF5FA2'} fillOpacity="0.72" />
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (projectId === 'byte-gaming-center') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 75% 20%, rgba(230,173,74,0.16), transparent 55%), linear-gradient(145deg, #070b17 0%, #0e1426 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          <rect x="18" y="24" width="98" height="152" rx="8" fill="#0e1426" stroke="#F1EFE9" strokeOpacity="0.16" />
          <rect x="30" y="38" width="48" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.45" />
          <rect x="30" y="54" width="74" height="36" rx="5" stroke="#64DBE2" strokeOpacity="0.55" strokeDasharray="3 3" />
          <rect x="30" y="100" width="34" height="24" rx="4" fill="#060914" />
          <rect x="70" y="100" width="34" height="24" rx="4" fill="#060914" />
          <rect x="30" y="132" width="74" height="18" rx="4" fill="#64DBE2" fillOpacity="0.22" />
          <path d="M122 100 H138" stroke="#64DBE2" strokeWidth="1.5" strokeOpacity="0.65" />
          <rect x="144" y="24" width="98" height="152" rx="8" fill="#0e1426" stroke="#64DBE2" strokeOpacity="0.48" />
          <rect x="156" y="38" width="56" height="6" rx="3" fill="#64DBE2" fillOpacity="0.82" />
          {[0, 1, 2].map((row) =>
            [0, 1, 2].map((col) => {
              const active = row === 1 && col === 1;
              return (
                <rect
                  key={`${row}-${col}`}
                  x={156 + col * 26}
                  y={58 + row * 24}
                  width="20"
                  height="18"
                  rx="4"
                  fill={active ? '#64DBE2' : '#060914'}
                  stroke={active ? '#64DBE2' : '#F1EFE9'}
                  strokeOpacity={active ? 1 : 0.18}
                />
              );
            })
          )}
          <rect x="156" y="138" width="74" height="22" rx="5" fill="#64DBE2" />
          <path d="M248 100 H264" stroke="#E6AD4A" strokeWidth="1.5" strokeOpacity="0.68" />
          <rect x="270" y="24" width="92" height="152" rx="8" fill="#0e1426" stroke="#E6AD4A" strokeOpacity="0.52" />
          <circle cx="316" cy="68" r="18" stroke="#64DBE2" strokeWidth="2" />
          <path d="M308 68 L314 74 L325 61" stroke="#64DBE2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="286" y="140" width="60" height="18" rx="5" fill="#E6AD4A" fillOpacity="0.82" />
        </svg>
      </div>
    );
  }

  if (projectId === 'siakad-smk-bakti-jaya') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(100,219,226,0.14), transparent 55%), linear-gradient(145deg, #060914 0%, #0e1426 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          <rect x="24" y="34" width="92" height="54" rx="8" fill="#0e1426" stroke="#64DBE2" strokeOpacity="0.68" />
          <rect x="40" y="48" width="60" height="6" rx="3" fill="#64DBE2" />
          <rect x="144" y="34" width="92" height="54" rx="8" fill="#0e1426" stroke="#F1EFE9" strokeOpacity="0.24" />
          <rect x="160" y="48" width="56" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.82" />
          <rect x="264" y="34" width="92" height="54" rx="8" fill="#0e1426" stroke="#E6AD4A" strokeOpacity="0.68" />
          <rect x="280" y="48" width="58" height="6" rx="3" fill="#E6AD4A" />
          <line x1="116" y1="61" x2="144" y2="61" stroke="#64DBE2" strokeOpacity="0.6" strokeWidth="1.5" />
          <line x1="236" y1="61" x2="264" y2="61" stroke="#E6AD4A" strokeOpacity="0.62" strokeWidth="1.5" />
          <line x1="190" y1="88" x2="190" y2="116" stroke="#F1EFE9" strokeOpacity="0.36" strokeWidth="1.5" />
          <rect x="46" y="116" width="288" height="64" rx="8" fill="#0e1426" stroke="#F1EFE9" strokeOpacity="0.16" />
          <rect x="62" y="132" width="48" height="6" rx="3" fill="#64DBE2" fillOpacity="0.8" />
          <rect x="140" y="132" width="64" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.48" />
          <rect x="234" y="132" width="54" height="6" rx="3" fill="#E6AD4A" fillOpacity="0.68" />
          <rect x="62" y="152" width="58" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.28" />
          <rect x="140" y="152" width="76" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.22" />
          <rect x="234" y="152" width="48" height="6" rx="3" fill="#64DBE2" fillOpacity="0.48" />
        </svg>
      </div>
    );
  }

  if (projectId === 'project-01') {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
        style={{
          background:
            'radial-gradient(circle at 80% 80%, rgba(100,219,226,0.14), transparent 56%), linear-gradient(145deg, #060914 0%, #0e1426 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
          <rect x="28" y="24" width="324" height="152" rx="10" fill="#080c19" stroke="#64DBE2" strokeOpacity="0.34" />
          <line x1="28" y1="50" x2="352" y2="50" stroke="#F1EFE9" strokeOpacity="0.12" />
          <circle cx="46" cy="37" r="3.5" fill="#E6AD4A" fillOpacity="0.78" />
          <circle cx="60" cy="37" r="3.5" fill="#64DBE2" fillOpacity="0.78" />
          <rect x="48" y="68" width="124" height="7" rx="3.5" fill="#64DBE2" fillOpacity="0.85" />
          <rect x="48" y="88" width="212" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.45" />
          <rect x="48" y="106" width="180" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.35" />
          <rect x="48" y="124" width="152" height="6" rx="3" fill="#E6AD4A" fillOpacity="0.68" />
          <rect x="48" y="146" width="84" height="7" rx="3.5" fill="#64DBE2" fillOpacity="0.58" />
        </svg>
      </div>
    );
  }

  // Generic visual for newly discovered GitHub repositories
  return (
    <div
      className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] flex items-center justify-center p-4`}
      style={{
        background:
          'radial-gradient(circle at 24% 28%, rgba(100,219,226,0.18), transparent 54%), radial-gradient(circle at 78% 76%, rgba(230,173,74,0.16), transparent 56%), linear-gradient(145deg, #060914 0%, #0e1426 100%)',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 380 200" className="w-full h-full max-w-[380px]" fill="none">
        <rect x="42" y="28" width="296" height="144" rx="12" fill="#0e1426" stroke="#64DBE2" strokeOpacity="0.36" />
        <circle cx="88" cy="70" r="10" stroke="#64DBE2" strokeWidth="1.8" />
        <circle cx="88" cy="130" r="10" stroke="#E6AD4A" strokeWidth="1.8" />
        <circle cx="156" cy="100" r="10" stroke="#F4D18B" strokeWidth="1.8" />
        <path d="M98 70 H126 V100 H146 M98 130 H126 V100" stroke="#64DBE2" strokeOpacity="0.65" strokeWidth="1.6" />
        <rect x="190" y="62" width="116" height="8" rx="4" fill="#F1EFE9" fillOpacity="0.82" />
        <rect x="190" y="84" width="92" height="6" rx="3" fill="#64DBE2" fillOpacity="0.68" />
        <rect x="190" y="106" width="108" height="6" rx="3" fill="#F1EFE9" fillOpacity="0.35" />
        <rect x="190" y="128" width="76" height="14" rx="4" fill="#E6AD4A" fillOpacity="0.72" />
      </svg>
    </div>
  );
}
