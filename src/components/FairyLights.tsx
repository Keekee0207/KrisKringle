import { useState } from 'react';

const BULBS = [
  { x: 40, y: 24, color: '#ffcf5c', glow: '#ffd97d', delay: '0s' },
  { x: 112, y: 31, color: '#ff4d5a', glow: '#ff6b78', delay: '0.6s' },
  { x: 186, y: 25, color: '#ffe599', glow: '#fff0b3', delay: '1.1s' },
  { x: 262, y: 22, color: '#ffcf5c', glow: '#ffd97d', delay: '0.3s' },
  { x: 336, y: 30, color: '#ff4d5a', glow: '#ff6b78', delay: '1.7s' },
  { x: 412, y: 31, color: '#ffe599', glow: '#fff0b3', delay: '0.9s' },
  { x: 486, y: 24, color: '#ffcf5c', glow: '#ffd97d', delay: '2.1s' },
  { x: 562, y: 24, color: '#ff4d5a', glow: '#ff6b78', delay: '0.5s' },
  { x: 638, y: 32, color: '#ffe599', glow: '#fff0b3', delay: '1.4s' },
  { x: 714, y: 27, color: '#ffcf5c', glow: '#ffd97d', delay: '0.2s' },
  { x: 790, y: 22, color: '#ff4d5a', glow: '#ff6b78', delay: '1.9s' },
  { x: 866, y: 29, color: '#ffe599', glow: '#fff0b3', delay: '0.8s' },
  { x: 942, y: 32, color: '#ffcf5c', glow: '#ffd97d', delay: '1.5s' },
  { x: 1018, y: 25, color: '#ff4d5a', glow: '#ff6b78', delay: '0.4s' },
  { x: 1094, y: 23, color: '#fffdf8', glow: '#ffffff', delay: '2.3s' },
  { x: 1168, y: 31, color: '#ffcf5c', glow: '#ffd97d', delay: '1.0s' },
  { x: 1244, y: 28, color: '#ff4d5a', glow: '#ff6b78', delay: '0.7s' },
  { x: 1320, y: 24, color: '#ffe599', glow: '#fff0b3', delay: '1.6s' },
  { x: 1396, y: 30, color: '#ffcf5c', glow: '#ffd97d', delay: '2.0s' },
];

export function FairyLights() {
  const [offMap, setOffMap] = useState<Record<number, boolean>>({});

  const toggleBulb = (idx: number) => {
    setOffMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="fairy-garland" aria-hidden="true">
      <svg viewBox="0 0 1440 86" preserveAspectRatio="none">
        <defs>
          <radialGradient id="bulbGlowWarm" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stopColor="#fff8d6" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#ffcf5c" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ffcf5c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bulbGlowRed" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stopColor="#ffd4d8" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#ff4d5a" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ff4d5a" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Draped black wire */}
        <path
          d="M-10,10 Q110,44 230,12 Q370,46 510,12 Q650,46 790,12 Q930,46 1070,12 Q1210,46 1350,12 Q1410,32 1455,14"
          fill="none"
          stroke="#131111"
          strokeWidth="2.4"
        />

        {BULBS.map((b, i) => {
          const isOff = Boolean(offMap[i]);
          const isRed = b.color === '#ff4d5a';
          const tilt = (i % 3 === 0 ? -7 : i % 3 === 1 ? 6 : -2);
          return (
            <g
              key={b.x}
              className={`bulb ${isOff ? 'is-off' : ''}`}
              transform={`translate(${b.x}, ${b.y}) rotate(${tilt})`}
              onClick={() => toggleBulb(i)}
              style={{ ['--d' as string]: b.delay }}
            >
              {/* Socket */}
              <rect x="-4" y="-8" width="8" height="9" rx="2" fill="#1b1817" />
              {/* Ambient bloom */}
              <circle
                className="bulb-bloom"
                cx="0"
                cy="12"
                r="26"
                fill={isRed ? 'url(#bulbGlowRed)' : 'url(#bulbGlowWarm)'}
              />
              {/* Glass shell */}
              <path
                d="M-5.5,1 C-7.5,8 -7,19 0,21 C7,19 7.5,8 5.5,1 Z"
                fill="#4a191b"
                opacity="0.45"
              />
              {/* Lit bulb */}
              <path
                className="bulb-on"
                d="M-5.5,1 C-7.5,8 -7,19 0,21 C7,19 7.5,8 5.5,1 Z"
                fill={b.color}
              />
              {/* Inner filament highlight */}
              <ellipse className="bulb-on" cx="-1.5" cy="9" rx="1.6" ry="5" fill="#ffffff" opacity="0.72" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
