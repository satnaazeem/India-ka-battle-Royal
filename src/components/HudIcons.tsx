import React from 'react';
import { ISLAND_RADIUS, LANDMARKS } from '../game/catalog';
import type { MinimapDot, SafeZoneState, WeaponId } from '../game/types';

export function IslandRoyaleLogo({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox={compact ? '0 0 260 56' : '0 0 420 108'}
      className={compact ? 'h-10 w-auto select-none' : 'h-24 w-auto max-w-[85vw] select-none'}
      aria-label="ISLAND ROYALE"
    >
      <defs>
        <linearGradient id="irGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F8E3A6" />
          <stop offset="52%" stopColor="#CFA055" />
          <stop offset="100%" stopColor="#8E6322" />
        </linearGradient>
      </defs>
      {compact ? (
        <g>
          <path d="M10 42 L24 12 L38 42 Z" fill="#48771A" stroke="#CFA055" strokeWidth="2.5" />
          <circle cx="24" cy="22" r="4.5" fill="#FDF3D5" />
          <text
            x="50"
            y="38"
            fill="url(#irGold)"
            stroke="#24130B"
            strokeWidth="4"
            paintOrder="stroke fill"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="34"
            letterSpacing="2"
          >
            ISLAND ROYALE
          </text>
        </g>
      ) : (
        <g>
          <path d="M210 6 L224 22 L210 38 L196 22 Z" fill="#48771A" stroke="#CFA055" strokeWidth="2.5" />
          <path d="M180 22 L240 22" stroke="#CFA055" strokeWidth="2" opacity="0.85" />
          <text
            x="210"
            y="78"
            textAnchor="middle"
            fill="url(#irGold)"
            stroke="#21110A"
            strokeWidth="9"
            paintOrder="stroke fill"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="64"
            letterSpacing="3"
          >
            ISLAND ROYALE
          </text>
          <text
            x="210"
            y="101"
            textAnchor="middle"
            fill="#FDF3D5"
            stroke="#21110A"
            strokeWidth="4"
            paintOrder="stroke fill"
            fontFamily="DM Sans, sans-serif"
            fontWeight="600"
            fontSize="13"
            letterSpacing="4.5"
          >
            TROPICAL TACTICAL DROP
          </text>
        </g>
      )}
    </svg>
  );
}

export function WeaponSilhouette({ weaponId, className = 'w-14 h-6' }: { weaponId: WeaponId; className?: string }) {
  return (
    <svg viewBox="0 0 80 30" className={className} fill="none" aria-hidden="true">
      {weaponId === 'ak47' && (
        <g fill="currentColor">
          <rect x="6" y="12" width="16" height="8" rx="1" opacity="0.85" />
          <rect x="20" y="9" width="32" height="8" rx="1" />
          <rect x="52" y="11" width="22" height="3" rx="0.5" />
          <path d="M35 17 L41 17 L44 27 L39 27 Z" opacity="0.9" />
          <path d="M23 17 L28 17 L25 25 L20 25 Z" />
          <rect x="69" y="8" width="2" height="4" />
        </g>
      )}
      {weaponId === 'mp40' && (
        <g fill="currentColor">
          <rect x="10" y="12" width="14" height="3" rx="1" opacity="0.7" />
          <rect x="22" y="10" width="28" height="7" rx="1" />
          <rect x="50" y="12" width="18" height="3" rx="0.5" />
          <rect x="39" y="17" width="4" height="10" rx="0.5" />
          <path d="M26 17 L31 17 L29 25 L24 25 Z" />
        </g>
      )}
      {weaponId === 'm1887' && (
        <g fill="currentColor">
          <rect x="6" y="13" width="18" height="7" rx="1" opacity="0.85" />
          <rect x="22" y="10" width="18" height="7" rx="1" />
          <rect x="40" y="10" width="34" height="3.2" rx="0.5" />
          <rect x="40" y="14.2" width="28" height="2.4" rx="0.5" opacity="0.8" />
          <path d="M27 17 L36 17 L34 22 L28 22 Z" opacity="0.85" />
        </g>
      )}
      {weaponId === 'awm' && (
        <g fill="currentColor">
          <rect x="3" y="12" width="18" height="7" rx="1" opacity="0.85" />
          <rect x="20" y="10" width="26" height="7" rx="1" />
          <rect x="46" y="12" width="30" height="2.6" rx="0.5" />
          <rect x="74" y="11" width="4" height="4.6" rx="0.5" />
          <rect x="26" y="4" width="18" height="4.5" rx="1" opacity="0.92" />
          <rect x="31" y="8.5" width="2" height="2" />
          <rect x="39" y="8.5" width="2" height="2" />
          <rect x="31" y="17" width="6" height="7" rx="0.5" />
        </g>
      )}
      {weaponId === 'desert_eagle' && (
        <g fill="currentColor">
          <rect x="24" y="6" width="32" height="7" rx="1" />
          <rect x="26" y="13" width="26" height="4" rx="0.5" opacity="0.85" />
          <path d="M26 17 L34 17 L31 27 L23 27 Z" />
          <rect x="52" y="4" width="3" height="2.5" />
        </g>
      )}
    </svg>
  );
}

export function MinimapCircle({
  playerX,
  playerZ,
  yawDeg,
  safeZone,
  dots,
  onClick,
}: {
  playerX: number;
  playerZ: number;
  yawDeg: number;
  safeZone: SafeZoneState;
  dots: MinimapDot[];
  onClick: () => void;
}) {
  const size = 148;
  const half = size / 2;
  const scale = (half - 6) / ISLAND_RADIUS;
  const toMap = (wx: number, wz: number) => ({
    x: half + wx * scale,
    y: half + wz * scale,
  });
  const p = toMap(playerX, playerZ);
  const sz = toMap(safeZone.centerX, safeZone.centerZ);
  const tsz = toMap(safeZone.targetCenterX, safeZone.targetCenterZ);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open full tactical map"
      className="relative rounded-full border-2 border-[#CFA055] bg-[#1E4F59] shadow-[0_8px_24px_rgba(12,6,3,0.65)] overflow-hidden cursor-pointer hover:border-[#F5CE7A] transition-colors"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Ocean */}
        <circle cx={half} cy={half} r={half} fill="#256F7A" />
        {/* Island landmass silhouette */}
        <circle cx={half} cy={half} r={ISLAND_RADIUS * scale * 0.9} fill="#E3C88B" />
        <circle cx={half} cy={half} r={ISLAND_RADIUS * scale * 0.8} fill="#769D3B" />
        <circle cx={half} cy={half - 4} r={ISLAND_RADIUS * scale * 0.45} fill="#48771A" opacity="0.55" />
        {/* Ring road */}
        <circle cx={half} cy={half} r={38 * scale} fill="none" stroke="#B5925B" strokeWidth="2.5" opacity="0.7" />
        <line x1={half} y1={half - 50} x2={half} y2={half + 50} stroke="#B5925B" strokeWidth="2" opacity="0.65" />
        <line x1={half - 50} y1={half - 8} x2={half + 50} y2={half - 8} stroke="#B5925B" strokeWidth="2" opacity="0.65" />

        {/* Target safe zone (dashed cream) */}
        <circle
          cx={tsz.x}
          cy={tsz.y}
          r={Math.max(4, safeZone.targetRadius * scale)}
          fill="none"
          stroke="#FDF3D5"
          strokeWidth="1.2"
          strokeDasharray="3 3"
          opacity="0.85"
        />
        {/* Current safe zone (metallic gold) */}
        <circle
          cx={sz.x}
          cy={sz.y}
          r={Math.max(4, safeZone.radius * scale)}
          fill="none"
          stroke="#CFA055"
          strokeWidth="2.2"
        />

        {/* Crates, Jeeps, Bots */}
        {dots.map((d, i) => {
          const pt = toMap(d.x, d.z);
          if (d.kind === 'crate') {
            return <rect key={i} x={pt.x - 2.5} y={pt.y - 2.5} width="5" height="5" fill="#F5CE7A" stroke="#331D14" strokeWidth="0.6" />;
          }
          if (d.kind === 'jeep') {
            return <rect key={i} x={pt.x - 3} y={pt.y - 2} width="6" height="4" rx="1" fill="#FDF3D5" stroke="#331D14" strokeWidth="0.6" />;
          }
          if (d.kind === 'bot') {
            return <circle key={i} cx={pt.x} cy={pt.y} r="2.2" fill="#E35D3A" />;
          }
          return null;
        })}

        {/* Landmarks */}
        {LANDMARKS.slice(0, 3).map((lm) => {
          const pt = toMap(lm.x, lm.z);
          return <circle key={lm.id} cx={pt.x} cy={pt.y} r="2" fill="#331D14" opacity="0.65" />;
        })}

        {/* Player heading cone + dot */}
        <g transform={`translate(${p.x}, ${p.y}) rotate(${yawDeg})`}>
          <path d="M0 0 L-7 -18 A20 20 0 0 1 7 -18 Z" fill="#FDF3D5" opacity="0.32" />
          <polygon points="0,-6 4.5,4 0,2 -4.5,4" fill="#FDF3D5" stroke="#331D14" strokeWidth="1" />
        </g>
      </svg>
      <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 font-mono-num text-[10px] font-bold px-1.5 rounded bg-[#331D14]/85 text-[#F5CE7A]">
        M
      </span>
    </button>
  );
}

export function ScopeReticleOverlay({ weaponName, zoomLabel = '2x' }: { weaponName: string; zoomLabel?: string }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
      {/* Dark optical vignette ring */}
      <div
        className="w-full h-full absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, transparent 29%, rgba(20, 12, 8, 0.88) 44%, rgba(12, 7, 4, 0.96) 100%)',
        }}
      />
      {/* Tactical lens housing */}
      <svg viewBox="0 0 400 400" className="relative w-[min(78vw,66vh)] h-[min(78vw,66vh)]">
        <circle cx="200" cy="200" r="184" fill="none" stroke="#CFA055" strokeWidth="3.5" opacity="0.92" />
        <circle cx="200" cy="200" r="176" fill="none" stroke="#331D14" strokeWidth="2" />
        {/* Rangefinder ticks */}
        <line x1="20" y1="200" x2="176" y2="200" stroke="#FDF3D5" strokeWidth="1.5" opacity="0.85" />
        <line x1="224" y1="200" x2="380" y2="200" stroke="#FDF3D5" strokeWidth="1.5" opacity="0.85" />
        <line x1="200" y1="20" x2="200" y2="176" stroke="#FDF3D5" strokeWidth="1.5" opacity="0.85" />
        <line x1="200" y1="224" x2="200" y2="380" stroke="#FDF3D5" strokeWidth="1.5" opacity="0.85" />
        {[110, 132, 154, 246, 268, 290].map((t) => (
          <line key={`h-${t}`} x1={t} y1="194" x2={t} y2="206" stroke="#CFA055" strokeWidth="1.4" />
        ))}
        {[240, 262, 284, 306].map((t) => (
          <line key={`v-${t}`} x1="192" y1={t} x2="208" y2={t} stroke="#CFA055" strokeWidth="1.4" />
        ))}
        {/* Center chevron & gold dot */}
        <circle cx="200" cy="200" r="3" fill="#F5CE7A" />
        <path d="M190 212 L200 202 L210 212" fill="none" stroke="#F5CE7A" strokeWidth="2" />
        <text x="200" y="346" textAnchor="middle" fill="#CFA055" fontFamily="JetBrains Mono, monospace" fontSize="13" fontWeight="700">
          {zoomLabel} ADS · {weaponName}
        </text>
      </svg>
    </div>
  );
}
