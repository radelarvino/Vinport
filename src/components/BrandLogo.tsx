import { Language, ThemeMode } from '../data/types';

interface BrandLogoProps {
  theme: ThemeMode;
  language: Language;
}

export function BrandLogo({ theme, language }: BrandLogoProps) {
  const isDark = theme === 'dark';
  const aria = language === 'id' ? 'Radel A. — Kembali ke beranda' : 'Radel A. — Back to home';

  const cCyan = isDark ? '#5CE1E6' : '#1F4E5F';
  const cGold = isDark ? '#F5B942' : '#9E6E24';
  const cIce = isDark ? '#EEF0FA' : '#1F2A3C';
  const cCoreBg = isDark ? '#080F32' : '#F8F6F1';

  return (
    <span
      aria-label={aria}
      className="group relative inline-flex items-center justify-center w-11 h-11 shrink-0 select-none"
    >
      {/* Subtle radial energy glow behind emblem */}
      <span
        aria-hidden="true"
        className="brand-logo-glow pointer-events-none absolute inset-0 rounded-full opacity-55 group-hover:opacity-100 transition-opacity duration-300"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(92,225,230,0.34) 0%, rgba(245,185,66,0.14) 50%, transparent 74%)'
            : 'radial-gradient(circle, rgba(31,78,95,0.22) 0%, rgba(158,110,36,0.12) 52%, transparent 76%)',
        }}
      />

      <svg
        viewBox="0 0 64 64"
        className="relative w-11 h-11 overflow-visible transition-transform duration-300 ease-out group-hover:scale-105"
        fill="none"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="brand-grad-primary" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={cCyan} />
            <stop offset="52%" stopColor={cGold} />
            <stop offset="100%" stopColor={isDark ? '#FF5FA2' : '#2B4C7E'} />
          </linearGradient>
          <linearGradient id="brand-grad-mono" x1="18" y1="18" x2="46" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={cIce} />
            <stop offset="100%" stopColor={cCyan} />
          </linearGradient>
        </defs>

        {/* Layer 1: Outer counter-rotating broken Vernier orbital ring */}
        <g className="brand-orbit-ccw">
          <circle
            cx="32"
            cy="32"
            r="28.5"
            stroke="url(#brand-grad-primary)"
            strokeWidth="1.25"
            strokeOpacity="0.65"
            strokeDasharray="16 8 4 8"
            strokeLinecap="round"
          />
          <circle cx="32" cy="3.5" r="1.9" fill={cCyan} />
          <circle cx="32" cy="60.5" r="1.5" fill={cGold} />
        </g>

        {/* Layer 2: Inner rotating micro-arc armor ring */}
        <g className="brand-orbit-cw">
          <circle
            cx="32"
            cy="32"
            r="23.2"
            stroke={cGold}
            strokeWidth="1.15"
            strokeOpacity="0.58"
            strokeDasharray="9 12"
            strokeLinecap="round"
          />
          <circle cx="55.2" cy="32" r="1.35" fill={cGold} />
        </g>

        {/* Layer 3: Chamfered hexagonal stealth shield core */}
        <polygon
          points="32,12 49.3,22 49.3,42 32,52 14.7,42 14.7,22"
          fill={cCoreBg}
          fillOpacity={isDark ? 0.9 : 0.94}
          stroke="url(#brand-grad-primary)"
          strokeWidth="1.5"
        />

        {/* Animated sweeping energy trace along the hex perimeter */}
        <polygon
          className="brand-hex-pulse"
          points="32,12 49.3,22 49.3,42 32,52 14.7,42 14.7,22"
          fill="none"
          stroke={cCyan}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="24 96"
        />

        {/* Layer 4: Pure geometric symbol (zero letters) — Libra equilibrium arch + Arc-Reactor prism */}
        <g strokeLinecap="round" strokeLinejoin="round">
          {/* Outer inverted Mark reactor delta frame */}
          <polygon
            points="32,42.5 21.5,24.5 42.5,24.5"
            fill="none"
            stroke="url(#brand-grad-mono)"
            strokeWidth="1.9"
          />
          {/* Minimalist Libra arched balance wave */}
          <path
            d="M20.5 31.8H26.4A5.6 5.6 0 0 1 37.6 31.8H43.5"
            fill="none"
            stroke={cCyan}
            strokeWidth="2.15"
          />
          {/* Libra equilibrium baseline horizon */}
          <line
            x1="22.5"
            y1="36.2"
            x2="41.5"
            y2="36.2"
            stroke={cGold}
            strokeWidth="1.9"
          />
          {/* Vertical precision axis tick */}
          <line
            x1="32"
            y1="20.5"
            x2="32"
            y2="25.8"
            stroke={cIce}
            strokeWidth="1.4"
            strokeOpacity="0.85"
          />
        </g>

        {/* Layer 5: Pulsing central reactor core spark */}
        <circle className="brand-core-spark" cx="32" cy="30.2" r="2.2" fill={cGold} />
      </svg>
    </span>
  );
}
