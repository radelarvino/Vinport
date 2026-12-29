import { MouseEvent, ReactNode, useState } from 'react';

interface TiltSurfaceProps {
  children: ReactNode;
  motionPaused: boolean;
  className?: string;
  intensity?: number;
}

export function TiltSurface({
  children,
  motionPaused,
  className = '',
  intensity = 4,
}: TiltSurfaceProps) {
  const [state, setState] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (motionPaused) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const py = (e.clientY - rect.top) / Math.max(rect.height, 1);
    setState({
      rx: (0.5 - py) * intensity * 2,
      ry: (px - 0.5) * intensity * 2,
      gx: px * 100,
      gy: py * 100,
      hovering: true,
    });
  };

  const handleLeave = () => {
    setState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });
  };

  return (
    <div
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={
        motionPaused
          ? undefined
          : {
              transform: state.hovering
                ? `perspective(1000px) rotateX(${state.rx.toFixed(2)}deg) rotateY(${state.ry.toFixed(2)}deg) translate3d(0, -2px, 0)`
                : 'perspective(1000px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)',
            }
      }
      className={`relative overflow-hidden surface-card will-change-transform ${className}`}
    >
      {/* Pointer-following subtle holographic refraction sheen */}
      {!motionPaused && (
        <div
          aria-hidden="true"
          style={{
            opacity: state.hovering ? 1 : 0,
            background: `radial-gradient(280px circle at ${state.gx.toFixed(1)}% ${state.gy.toFixed(
              1
            )}%, rgba(92, 225, 230, 0.14), rgba(245, 185, 66, 0.06) 42%, transparent 72%)`,
          }}
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        />
      )}
      <div className="relative z-10 h-full flex flex-col justify-between">{children}</div>
    </div>
  );
}
