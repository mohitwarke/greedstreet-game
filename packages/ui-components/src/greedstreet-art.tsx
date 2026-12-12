// GREEDSTREET 1990s Painted 2.5D Vector Illustrations & City Backdrop
import React from 'react';
import { motion } from 'framer-motion';

export const Die3D: React.FC<{ value: number; size?: number; className?: string }> = ({
  value,
  size = 34,
  className = '',
}) => {
  const pips: Record<number, [number, number][]> = {
    1: [[16, 16]],
    2: [[9, 9], [23, 23]],
    3: [[9, 9], [16, 16], [23, 23]],
    4: [[9, 9], [23, 9], [9, 23], [23, 23]],
    5: [[9, 9], [23, 9], [16, 16], [9, 23], [23, 23]],
    6: [[9, 8], [23, 8], [9, 16], [23, 16], [9, 24], [23, 24]],
  };
  const coords = pips[value] || pips[5];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      className={className}
      aria-label={`Die ${value}`}
    >
      {/* 2.5D Bottom Shadow */}
      <rect x="3" y="5" width="30" height="30" rx="7" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2.5" />
      {/* Top White Face */}
      <rect x="2" y="2" width="30" height="30" rx="7" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
      {coords.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx + 1} cy={cy + 1} r="2.7" fill="#0f172a" />
      ))}
    </svg>
  );
};

// Real 6-faced CSS 3D Cube Die
const FACE_ROTATIONS: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: -90, y: 0 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: 90, y: 0 },
  6: { x: 180, y: 0 },
};

const CUBE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export const CubeDice3D: React.FC<{
  value: number;
  rolling?: boolean;
  size?: number;
  rollKey?: string | number;
  scatterX?: number;
}> = React.memo(({ value, rolling = false, size = 46, rollKey, scatterX = 0 }) => {
  const half = size / 2;
  const target = FACE_ROTATIONS[value] || FACE_ROTATIONS[1];
  const spinCyclesRef = React.useRef(0);
  const lastRollKeyRef = React.useRef(rollKey);
  if (rollKey !== lastRollKeyRef.current) {
    lastRollKeyRef.current = rollKey;
    spinCyclesRef.current += 1;
  }
  const spinDeg = spinCyclesRef.current * 720;

  const renderFace = (faceVal: number, transform: string) => {
    const activePips = CUBE_PIPS[faceVal];
    return (
      <div
        key={faceVal}
        style={{
          position: 'absolute',
          inset: 0,
          transform,
          backfaceVisibility: 'hidden',
          background: 'linear-gradient(145deg, #ffffff 0%, #f1f5f9 65%, #cbd5e1 100%)',
          border: '1.5px solid rgba(255,255,255,0.9)',
          borderRadius: Math.round(size * 0.3),
          boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.95), 0 3px 8px rgba(15,23,42,0.22)',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gridTemplateRows: 'repeat(3, 1fr)',
          padding: Math.max(6, Math.floor(size * 0.2)),
          gap: 2,
          placeItems: 'center',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '5%',
            left: '10%',
            right: '10%',
            height: '38%',
            borderRadius: '999px',
            background: 'linear-gradient(180deg, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 100%)',
            pointerEvents: 'none',
          }}
        />
        {Array.from({ length: 9 }, (_, i) => (
          <span
            key={i}
            style={{
              position: 'relative',
              zIndex: 1,
              width: Math.max(5, Math.floor(size * 0.18)),
              height: Math.max(5, Math.floor(size * 0.18)),
              borderRadius: '999px',
              background: activePips.includes(i)
                ? faceVal === 1
                  ? '#dc2626'
                  : '#0f172a'
                : 'transparent',
            }}
          />
        ))}
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        perspective: 320,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          position: 'absolute',
          bottom: -7,
          width: size * 0.82,
          height: 8,
          borderRadius: '999px',
          background: 'rgba(15,23,42,0.34)',
          transform: rolling ? 'scale(0.8)' : 'scale(1)',
          transition: 'transform 260ms ease-out',
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          transformStyle: 'preserve-3d',
          willChange: 'transform',
          transform: `translate3d(${rolling ? scatterX * 0.6 : 0}px, ${rolling ? -14 : 0}px, 0) scale(${rolling ? 1.12 : 1}) rotateX(${spinDeg + target.x - 14}deg) rotateY(${spinDeg + target.y + 18}deg)`,
          transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {renderFace(1, `translateZ(${half}px)`)}
        {renderFace(6, `rotateY(180deg) translateZ(${half}px)`)}
        {renderFace(3, `rotateY(90deg) translateZ(${half}px)`)}
        {renderFace(4, `rotateY(-90deg) translateZ(${half}px)`)}
        {renderFace(2, `rotateX(90deg) translateZ(${half}px)`)}
        {renderFace(5, `rotateX(-90deg) translateZ(${half}px)`)}
      </div>
    </div>
  );
});

export const MiniHouse3D: React.FC<{ size?: number; className?: string }> = ({
  size = 14,
  className = '',
}) => (
  <svg
    width={className ? undefined : size}
    height={className ? undefined : size}
    viewBox="0 0 24 22"
    className={className}
    style={{ overflow: 'visible' }}
  >
    {/* Chimney */}
    <rect x="15.5" y="3" width="3" height="5" rx="0.6" fill="#15803d" stroke="#0f172a" strokeWidth="1.4" />
    {/* Outer white halo for contrast on green/dark tiles */}
    <polygon
      points="12,1.5 22.5,10 19.5,10 19.5,20.5 4.5,20.5 4.5,10 1.5,10"
      fill="none"
      stroke="#ffffff"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Main house body & pitched roof */}
    <polygon
      points="12,1.5 22.5,10 19.5,10 19.5,20.5 4.5,20.5 4.5,10 1.5,10"
      fill="#22c55e"
      stroke="#0f172a"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {/* Sunlit roof slope */}
    <polygon points="12,2.2 21.5,9.8 17.5,9.8 12,5.3" fill="#86efac" />
    {/* Shaded right wall depth */}
    <rect x="15" y="10" width="4" height="10" fill="#15803d" opacity="0.55" />
    {/* Warm window & wooden door */}
    <rect x="6.8" y="11.5" width="3.5" height="3.5" rx="0.6" fill="#fef08a" stroke="#0f172a" strokeWidth="0.9" />
    <rect x="12" y="13.5" width="4" height="6.5" rx="0.6" fill="#052e16" />
  </svg>
);

export const MiniHotel3D: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className = '',
}) => (
  <svg
    width={className ? undefined : size}
    height={className ? undefined : size}
    viewBox="0 0 26 22"
    className={className}
    style={{ overflow: 'visible' }}
  >
    {/* Outer white halo */}
    <polygon
      points="13,1.5 24,9 21.5,9 21.5,20.5 4.5,20.5 4.5,9 2,9"
      fill="none"
      stroke="#ffffff"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Main red hotel body */}
    <polygon
      points="13,1.5 24,9 21.5,9 21.5,20.5 4.5,20.5 4.5,9 2,9"
      fill="#ef4444"
      stroke="#0f172a"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {/* Roof highlight */}
    <polygon points="13,2.2 23,8.8 18.5,8.8 13,5" fill="#fca5a5" />
    {/* Lit hotel windows & entrance */}
    <rect x="7" y="10.5" width="3.5" height="3.2" rx="0.5" fill="#fef08a" stroke="#0f172a" strokeWidth="0.7" />
    <rect x="15.5" y="10.5" width="3.5" height="3.2" rx="0.5" fill="#fef08a" stroke="#0f172a" strokeWidth="0.7" />
    <rect x="11" y="14" width="4" height="6" rx="0.6" fill="#450a0a" />
  </svg>
);

export const PlayerAvatar: React.FC<{
  index: number;
  isAI?: boolean;
  size?: number;
}> = ({ index, isAI = false, size = 40 }) => {
  if (isAI) {
    // Cute Robot Avatar (Mr. Bot)
    return (
      <svg width={size} height={size} viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="22" fill="#e2e8f0" stroke="#0f172a" strokeWidth="3" />
        <line x1="24" y1="6" x2="24" y2="12" stroke="#0f172a" strokeWidth="2.5" />
        <circle cx="24" cy="6" r="2.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.5" />
        <rect x="12" y="12" width="24" height="22" rx="6" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2.5" />
        <rect x="15" y="16" width="18" height="9" rx="3" fill="#0f172a" />
        <circle cx="20" cy="20.5" r="2.3" fill="#38bdf8" />
        <circle cx="28" cy="20.5" r="2.3" fill="#38bdf8" />
        <rect x="18" y="28" width="12" height="3" rx="1" fill="#64748b" />
        <path d="M14 36 C16 33 32 33 34 36 L34 42 C30 45 18 45 14 42 Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
      </svg>
    );
  }
  const slot = index % 4;
  if (slot === 0) {
    // Player 1: Friendly man with tie
    return (
      <svg width={size} height={size} viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="22" fill="#fef3c7" stroke="#0f172a" strokeWidth="3" />
        <path d="M12 43 C13 34 35 34 36 43" fill="#2563eb" stroke="#0f172a" strokeWidth="2.5" />
        <polygon points="24,35 21,44 27,44" fill="#ef4444" />
        <circle cx="24" cy="22" r="10" fill="#fed7aa" stroke="#0f172a" strokeWidth="2.5" />
        <path d="M14 20 C14 10 34 10 34 20 C31 15 17 15 14 20 Z" fill="#78350f" stroke="#0f172a" strokeWidth="2" />
        <circle cx="20.5" cy="22" r="1.5" fill="#0f172a" />
        <circle cx="27.5" cy="22" r="1.5" fill="#0f172a" />
        <path d="M20.5 26.5 Q24 29.5 27.5 26.5" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (slot === 2) {
    // Player 3: Friendly curly-haired character
    return (
      <svg width={size} height={size} viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="22" fill="#dbeafe" stroke="#0f172a" strokeWidth="3" />
        <path d="M12 43 C13 34 35 34 36 43" fill="#f59e0b" stroke="#0f172a" strokeWidth="2.5" />
        <circle cx="24" cy="23" r="10" fill="#b47850" stroke="#0f172a" strokeWidth="2.5" />
        <path d="M13 21 C12 10 36 10 35 21 C32 16 16 16 13 21 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
        <circle cx="20.5" cy="23" r="1.5" fill="#0f172a" />
        <circle cx="27.5" cy="23" r="1.5" fill="#0f172a" />
        <path d="M20.5 27.5 Q24 30.5 27.5 27.5" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  // Player 4: Smiling woman with wavy hair
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="22" fill="#fee2e2" stroke="#0f172a" strokeWidth="3" />
      <path d="M12 24 C12 10 36 10 36 24 L37 36 L11 36 Z" fill="#7c2d12" stroke="#0f172a" strokeWidth="2.2" />
      <path d="M12 43 C13 34 35 34 36 43" fill="#10b981" stroke="#0f172a" strokeWidth="2.5" />
      <circle cx="24" cy="23" r="9.5" fill="#fed7aa" stroke="#0f172a" strokeWidth="2.5" />
      <circle cx="20.5" cy="22.5" r="1.5" fill="#0f172a" />
      <circle cx="27.5" cy="22.5" r="1.5" fill="#0f172a" />
      <path d="M20.5 26.8 Q24 29.8 27.5 26.8" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
};

export const TreasureChestSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 40"
    className={className}
    aria-label="Community Chest"
  >
    {/* Overflowing cash & gold glow inside open chest */}
    <rect x="11" y="5" width="26" height="12" rx="2" fill="#4ade80" stroke="#0f172a" strokeWidth="2" transform="rotate(-5 24 11)" />
    <circle cx="17" cy="14" r="3.5" fill="#facc15" stroke="#0f172a" strokeWidth="1.6" />
    <circle cx="31" cy="13.5" r="3.5" fill="#facc15" stroke="#0f172a" strokeWidth="1.6" />
    {/* Open blue lid tilted back */}
    <path d="M8 14 C8 5, 40 5, 40 14 L38 19 L10 19 Z" fill="#0284c7" stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />
    {/* Gold chest straps & bottom box */}
    <rect x="6" y="17" width="36" height="19" rx="4" fill="#38bdf8" stroke="#0f172a" strokeWidth="2.4" />
    <rect x="12" y="17" width="4" height="19" fill="#facc15" stroke="#0f172a" strokeWidth="1.4" />
    <rect x="32" y="17" width="4" height="19" fill="#facc15" stroke="#0f172a" strokeWidth="1.4" />
    <rect x="19.5" y="19" width="9" height="8" rx="2" fill="#facc15" stroke="#0f172a" strokeWidth="2" />
    <circle cx="24" cy="23" r="1.4" fill="#0f172a" />
  </svg>
);

export const SteamTrainSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 40"
    className={className}
    aria-label="Railroad"
  >
    {/* Smokestack & steam puff */}
    <rect x="11" y="9" width="6" height="9" rx="1" fill="#0f172a" />
    <rect x="9.5" y="7.5" width="9" height="3" rx="1" fill="#0f172a" />
    {/* Boiler + Cab silhouette */}
    <rect x="9" y="16" width="22" height="12" rx="3" fill="#0f172a" />
    <rect x="27" y="7" width="13" height="21" rx="2" fill="#0f172a" />
    <rect x="25" y="5.5" width="16.5" height="3.2" rx="1.2" fill="#0f172a" />
    <rect x="30" y="11" width="6.5" height="6.5" rx="1" fill="#ffffff" />
    {/* Cowcatcher */}
    <polygon points="3,28 10,20 10,28" fill="#0f172a" />
    {/* Connecting rod & bold locomotive wheels */}
    <circle cx="15" cy="31" r="4.5" fill="#0f172a" />
    <circle cx="15" cy="31" r="1.7" fill="#ffffff" />
    <circle cx="25" cy="31" r="4.5" fill="#0f172a" />
    <circle cx="25" cy="31" r="1.7" fill="#ffffff" />
    <circle cx="35.5" cy="30.5" r="5" fill="#0f172a" />
    <circle cx="35.5" cy="30.5" r="2" fill="#ffffff" />
  </svg>
);

export const ElectricBulbSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    className={className}
    aria-label="Electric Utility"
  >
    {/* Glowing Light Rays */}
    <g stroke="#f59e0b" strokeWidth="2.8" strokeLinecap="round">
      <line x1="24" y1="3" x2="24" y2="7" />
      <line x1="8" y1="10" x2="11.5" y2="13.5" />
      <line x1="40" y1="10" x2="36.5" y2="13.5" />
      <line x1="4" y1="22" x2="8.5" y2="22" />
      <line x1="44" y1="22" x2="39.5" y2="22" />
    </g>
    {/* Bright Yellow Glass Bulb */}
    <path
      d="M15 26 C12 22, 12 10, 24 10 C36 10, 36 22, 33 26 C30.5 29, 30 32, 30 34 H18 C18 32, 17.5 29, 15 26 Z"
      fill="#facc15"
      stroke="#0f172a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path d="M19 18 C19 15, 21.5 14, 24 14" stroke="#fef9c3" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    <path d="M20 27 L22.5 21 L25.5 21 L28 27" stroke="#0f172a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    {/* Screw Base */}
    <rect x="18.5" y="34" width="11" height="4" rx="1.2" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
    <rect x="19.5" y="38" width="9" height="3.5" rx="1.2" fill="#64748b" stroke="#0f172a" strokeWidth="2" />
    <path d="M21.5 41.5 H26.5 L25 44 H23 Z" fill="#0f172a" />
  </svg>
);

export const WaterFaucetSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    className={className}
    aria-label="Water Utility"
  >
    {/* Valve Handle */}
    <line x1="20" y1="8" x2="32" y2="8" stroke="#0f172a" strokeWidth="4" strokeLinecap="round" />
    <line x1="20" y1="8" x2="32" y2="8" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
    <rect x="24" y="8" width="4" height="7" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
    {/* Chrome Pipe Spout */}
    <path
      d="M42 20 H22 C15 20, 11 24, 11 31 H18 C18 27.5, 20 26.5, 23 26.5 H42 Z"
      fill="#cbd5e1"
      stroke="#0f172a"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <rect x="10" y="30" width="9" height="3.5" rx="1.2" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
    {/* Blue Water Drop */}
    <path
      d="M14.5 35.5 C14.5 35.5, 19.5 41.5, 19.5 44 C19.5 46.8, 17.3 48, 14.5 48 C11.7 48, 9.5 46.8, 9.5 44 C9.5 41.5, 14.5 35.5, 14.5 35.5 Z"
      fill="#38bdf8"
      stroke="#0f172a"
      strokeWidth="2"
    />
  </svg>
);

export const ChanceQuestionSVG: React.FC<{ color?: string; className?: string }> = ({
  color = '#ec4899',
  className = '',
}) => (
  <svg viewBox="0 0 40 48" className={className} aria-label="Chance">
    <path
      d="M12 17 C12 9.5, 28 9.5, 28 17 C28 22.5, 21.5 23.5, 21.5 28.5"
      fill="none"
      stroke="#0f172a"
      strokeWidth="9.5"
      strokeLinecap="round"
    />
    <path
      d="M12 17 C12 9.5, 28 9.5, 28 17 C28 22.5, 21.5 23.5, 21.5 28.5"
      fill="none"
      stroke={color}
      strokeWidth="5.5"
      strokeLinecap="round"
    />
    <circle cx="21.5" cy="37.5" r="4.8" fill={color} stroke="#0f172a" strokeWidth="2.2" />
  </svg>
);

export const IncomeTaxDiamondSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 44 44"
    className={className}
    aria-label="Income Tax"
  >
    <polygon
      points="22,4 40,22 22,40 4,22"
      fill="#fef08a"
      stroke="#0f172a"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
    <polygon
      points="22,10 34,22 22,34 10,22"
      fill="#f59e0b"
      stroke="#0f172a"
      strokeWidth="1.6"
    />
    <text x="22" y="26" textAnchor="middle" fontSize="13" fontWeight="900" fill="#0f172a">
      $
    </text>
  </svg>
);

export const MoneyBagSVG: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32">
    <path d="M12 6 L20 6 L18 10 L14 10 Z" fill="#d97706" stroke="#0f172a" strokeWidth="2" />
    <path d="M12 10 C6 14 5 27 16 27 C27 27 26 14 20 10 Z" fill="#fbbf24" stroke="#0f172a" strokeWidth="2.2" />
    <text x="16" y="22" textAnchor="middle" fontSize="11" fontWeight="900" fill="#78350f">$</text>
  </svg>
);

export const CityBackdropSVG: React.FC = () => (
  <div className="pointer-events-none fixed inset-0 overflow-hidden z-0 bg-[#64748b]">
    {/* Crisp Top-Down 90s Painted City Streets, Sidewalks, Crosswalks & Buildings */}
    <svg
      className="w-full h-full"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {/* Concrete Sidewalk Base */}
      <rect width="1600" height="900" fill="#94a3b8" />

      {/* Outer Asphalt Road Grid */}
      <rect x="0" y="60" width="1600" height="86" fill="#475569" />
      <rect x="0" y="818" width="1600" height="82" fill="#475569" />
      <rect x="276" y="0" width="96" height="900" fill="#475569" />
      <rect x="1228" y="0" width="96" height="900" fill="#475569" />

      {/* Yellow Dashed Road Lane Lines */}
      <line x1="0" y1="103" x2="1600" y2="103" stroke="#fde047" strokeWidth="3" strokeDasharray="18 14" />
      <line x1="0" y1="859" x2="1600" y2="859" stroke="#fde047" strokeWidth="3" strokeDasharray="18 14" />
      <line x1="324" y1="0" x2="324" y2="900" stroke="#fde047" strokeWidth="3" strokeDasharray="18 14" />
      <line x1="1276" y1="0" x2="1276" y2="900" stroke="#fde047" strokeWidth="3" strokeDasharray="18 14" />

      {/* White Zebra Crosswalks at Intersections */}
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={`cw-${i}`}>
          <rect x={286 + i * 16} y="46" width="9" height="14" fill="#f8fafc" opacity="0.9" />
          <rect x={1238 + i * 16} y="46" width="9" height="14" fill="#f8fafc" opacity="0.9" />
          <rect x={286 + i * 16} y="148" width="9" height="14" fill="#f8fafc" opacity="0.9" />
          <rect x={1238 + i * 16} y="148" width="9" height="14" fill="#f8fafc" opacity="0.9" />
          <rect x={286 + i * 16} y="802" width="9" height="14" fill="#f8fafc" opacity="0.9" />
          <rect x={1238 + i * 16} y="802" width="9" height="14" fill="#f8fafc" opacity="0.9" />
        </g>
      ))}

      {/* Painted 2.5D Buildings - Top Strip */}
      <g stroke="#0f172a" strokeWidth="3">
        <rect x="18" y="0" width="96" height="54" rx="4" fill="#ea580c" />
        <rect x="128" y="0" width="120" height="54" rx="4" fill="#0284c7" />
        <rect x="405" y="0" width="110" height="52" rx="4" fill="#d97706" />
        <rect x="530" y="0" width="130" height="52" rx="4" fill="#be123c" />
        <rect x="960" y="0" width="120" height="52" rx="4" fill="#0d9488" />
        <rect x="1095" y="0" width="110" height="52" rx="4" fill="#eab308" />
        <rect x="1350" y="0" width="110" height="54" rx="4" fill="#7c3aed" />
        <rect x="1474" y="0" width="110" height="54" rx="4" fill="#dc2626" />
      </g>

      {/* Painted 2.5D Buildings - Left City Block */}
      <g stroke="#0f172a" strokeWidth="3">
        <rect x="12" y="172" width="115" height="120" rx="6" fill="#c2410c" />
        <rect x="26" y="186" width="87" height="92" rx="3" fill="#9a3412" />
        <rect x="140" y="172" width="116" height="96" rx="6" fill="#0369a1" />
        <rect x="152" y="184" width="92" height="72" rx="3" fill="#0ea5e9" />

        <rect x="14" y="310" width="108" height="130" rx="6" fill="#eab308" />
        <rect x="136" y="290" width="120" height="145" rx="6" fill="#e11d48" />

        <rect x="16" y="460" width="114" height="150" rx="6" fill="#0f766e" />
        <rect x="144" y="455" width="112" height="130" rx="6" fill="#d97706" />

        <rect x="16" y="630" width="118" height="165" rx="6" fill="#0284c7" />
        <rect x="146" y="605" width="110" height="190" rx="6" fill="#15803d" />
      </g>

      {/* Painted 2.5D Buildings - Right City Block */}
      <g stroke="#0f172a" strokeWidth="3">
        <rect x="1344" y="172" width="116" height="118" rx="6" fill="#be123c" />
        <rect x="1472" y="172" width="116" height="128" rx="6" fill="#d97706" />

        <rect x="1344" y="310" width="116" height="140" rx="6" fill="#0284c7" />
        <rect x="1472" y="316" width="116" height="126" rx="6" fill="#16a34a" />

        <rect x="1344" y="470" width="116" height="145" rx="6" fill="#7c3aed" />
        <rect x="1472" y="460" width="116" height="155" rx="6" fill="#ea580c" />

        <rect x="1344" y="635" width="116" height="160" rx="6" fill="#0f766e" />
        <rect x="1472" y="630" width="116" height="165" rx="6" fill="#e11d48" />
      </g>

      {/* Sidewalk Trees */}
      {[
        [258, 180], [258, 420], [258, 720],
        [1335, 220], [1335, 510], [1335, 760],
      ].map(([cx, cy], idx) => (
        <g key={`tree-${idx}`}>
          <circle cx={cx + 3} cy={cy + 4} r="16" fill="#0f172a" opacity="0.35" />
          <circle cx={cx} cy={cy} r="16" fill="#22c55e" stroke="#0f172a" strokeWidth="2.5" />
          <circle cx={cx - 3} cy={cy - 3} r="8" fill="#4ade80" />
        </g>
      ))}
    </svg>

    {/* Animated Moving Top-Down Painted Cars */}
    <motion.div
      className="absolute top-[74px] left-0 w-9 h-5 rounded-md bg-rose-500 border-2 border-slate-950 shadow-md flex items-center justify-center"
      initial={{ x: '-6vw' }}
      animate={{ x: '106vw' }}
      transition={{ repeat: Infinity, duration: 11, ease: 'linear' }}
    >
      <div className="w-4 h-3 rounded-sm bg-sky-200 border border-slate-950" />
    </motion.div>

    <motion.div
      className="absolute top-[114px] left-0 w-9 h-5 rounded-md bg-cyan-400 border-2 border-slate-950 shadow-md flex items-center justify-center"
      initial={{ x: '106vw' }}
      animate={{ x: '-6vw' }}
      transition={{ repeat: Infinity, duration: 14, ease: 'linear' }}
    >
      <div className="w-4 h-3 rounded-sm bg-sky-100 border border-slate-950" />
    </motion.div>

    <motion.div
      className="absolute bottom-[18px] left-0 w-9 h-5 rounded-md bg-amber-400 border-2 border-slate-950 shadow-md flex items-center justify-center"
      initial={{ x: '-6vw' }}
      animate={{ x: '106vw' }}
      transition={{ repeat: Infinity, duration: 13, ease: 'linear' }}
    >
      <div className="w-4 h-3 rounded-sm bg-sky-100 border border-slate-950" />
    </motion.div>

    <motion.div
      className="hidden lg:flex absolute left-[292px] top-0 w-5 h-9 rounded-md bg-violet-500 border-2 border-slate-950 shadow-md items-center justify-center"
      initial={{ y: '-8vh' }}
      animate={{ y: '108vh' }}
      transition={{ repeat: Infinity, duration: 12, ease: 'linear' }}
    >
      <div className="w-3 h-4 rounded-sm bg-sky-100 border border-slate-950" />
    </motion.div>

    <motion.div
      className="hidden lg:flex absolute right-[292px] top-0 w-5 h-9 rounded-md bg-emerald-400 border-2 border-slate-950 shadow-md items-center justify-center"
      initial={{ y: '108vh' }}
      animate={{ y: '-8vh' }}
      transition={{ repeat: Infinity, duration: 10, ease: 'linear' }}
    >
      <div className="w-3 h-4 rounded-sm bg-sky-100 border border-slate-950" />
    </motion.div>
  </div>
);

// Animated Funny Cartoon Prisoner Behind Jail Bars (OG Monopoly Vibe)
export const JailCartoonSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    aria-label="Funny prisoner behind bars"
  >
    {/* Animated peeking cartoon prisoner */}
    <g className="jail-cartoon-bob">
      {/* Striped prisoner shirt */}
      <rect x="16" y="42" width="32" height="18" rx="6" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.5" />
      <line x1="17" y1="48" x2="47" y2="48" stroke="#0f172a" strokeWidth="3" />
      <line x1="17" y1="54" x2="47" y2="54" stroke="#0f172a" strokeWidth="3" />
      {/* Cartoon Head */}
      <circle cx="32" cy="29" r="13" fill="#fde68a" stroke="#0f172a" strokeWidth="2.5" />
      {/* Striped Prisoner Cap */}
      <path d="M20 23 C22 13, 42 13, 44 23 Z" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.5" />
      <path d="M24 19 H40" stroke="#0f172a" strokeWidth="2.5" />
      {/* Big Googly Eyes */}
      <circle cx="27" cy="28" r="3.6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.6" />
      <circle cx="37" cy="28" r="3.6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.6" />
      <circle className="jail-cartoon-pupil" cx="27.5" cy="28" r="1.6" fill="#0f172a" />
      <circle className="jail-cartoon-pupil" cx="37.5" cy="28" r="1.6" fill="#0f172a" />
      {/* Cheeky Grin */}
      <path d="M26 34 Q32 39 38 34" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </g>

    {/* Iron Vertical Jail Bars in Foreground */}
    {[13, 25, 38, 50].map((x) => (
      <rect
        key={x}
        x={x}
        y="4"
        width="3.5"
        height="56"
        rx="1.5"
        fill="#334155"
        stroke="#0f172a"
        strokeWidth="1.4"
      />
    ))}

    {/* Hands Gripping the Bars */}
    <circle cx="15" cy="40" r="3.4" fill="#fde68a" stroke="#0f172a" strokeWidth="2" />
    <circle cx="49" cy="40" r="3.4" fill="#fde68a" stroke="#0f172a" strokeWidth="2" />
  </svg>
);

// Classic OG Monopoly Police Officer Blowing Whistle ("GO TO JAIL")
export const GoToJailOfficerSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    aria-label="Go to Jail Officer"
  >
    {/* Navy Uniform Shoulders */}
    <path d="M14 58 C14 44, 46 44, 46 58 Z" fill="#1d4ed8" stroke="#0f172a" strokeWidth="2.5" />
    {/* Head */}
    <circle cx="29" cy="30" r="11.5" fill="#fde68a" stroke="#0f172a" strokeWidth="2.5" />
    {/* Classic Police Peaked Cap */}
    <path d="M17 24 C19 12, 39 12, 41 24 Z" fill="#1e3a8a" stroke="#0f172a" strokeWidth="2.5" />
    <rect x="16" y="22" width="27" height="4" rx="2" fill="#0f172a" />
    <circle cx="29" cy="18" r="2.6" fill="#facc15" stroke="#0f172a" strokeWidth="1.3" />
    {/* Mustache & Whistle */}
    <path d="M23 33 Q29 30 35 33" stroke="#0f172a" strokeWidth="2.6" strokeLinecap="round" />
    <rect x="34" y="32" width="8" height="4" rx="1.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.6" />
    {/* Pointing Arm & Finger */}
    <path d="M40 44 L56 38" stroke="#1d4ed8" strokeWidth="6" strokeLinecap="round" />
    <path d="M40 44 L56 38" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
    <circle cx="57" cy="37.5" r="3.2" fill="#fde68a" stroke="#0f172a" strokeWidth="1.8" />
  </svg>
);

// Classic OG Monopoly Red Free Parking Coupe
export const FreeParkingCarSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    className={className}
    aria-label="Free Parking"
  >
    <path d="M14 34 L20 20 H44 L50 34 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M22 23 H42 L46 32 H18 Z" fill="#bae6fd" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
    <rect x="10" y="33" width="44" height="14" rx="5" fill="#dc2626" stroke="#0f172a" strokeWidth="2.6" />
    <circle cx="19" cy="40" r="3" fill="#fef08a" stroke="#0f172a" strokeWidth="1.6" />
    <circle cx="45" cy="40" r="3" fill="#fef08a" stroke="#0f172a" strokeWidth="1.6" />
    <rect x="14" y="46" width="8" height="6" rx="2" fill="#0f172a" />
    <rect x="42" y="46" width="8" height="6" rx="2" fill="#0f172a" />
  </svg>
);

// Classic OG Monopoly Luxury Tax Diamond Ring
export const LuxuryTaxRingSVG: React.FC<{ size?: number; className?: string }> = ({
  size,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    className={className}
    aria-label="Luxury Tax"
  >
    <circle cx="24" cy="30" r="12.5" stroke="#facc15" strokeWidth="5.2" />
    <circle cx="24" cy="30" r="12.5" stroke="#0f172a" strokeWidth="1.8" />
    <polygon points="24,5 33,14 24,20.5 15,14" fill="#38bdf8" stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
    <line x1="24" y1="5" x2="24" y2="20" stroke="#e0f2fe" strokeWidth="1.2" />
  </svg>
);
