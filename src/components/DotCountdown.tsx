import { useEffect, useState } from 'react';

// 5x7 dot-matrix glyphs matching secretsanta.earth LED countdown
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['01110', '10001', '00001', '00110', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

function DotDigit({ char, size = 3.2 }: { char: string; size?: number }) {
  const rows = GLYPHS[char] || GLYPHS['0'];
  const gap = size * 0.48;
  const step = size + gap;
  const w = 5 * step - gap;
  const h = 7 * step - gap;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {rows.map((row, r) =>
        row.split('').map((bit, c) => (
          <circle
            key={`${r}-${c}`}
            cx={c * step + size / 2}
            cy={r * step + size / 2}
            r={size / 2}
            fill="currentColor"
            opacity={bit === '1' ? 1 : 0.14}
          />
        ))
      )}
    </svg>
  );
}

function DotColon({ size = 3.2 }: { size?: number }) {
  const gap = size * 0.48;
  const step = size + gap;
  const h = 7 * step - gap;
  return (
    <svg width={size + 2} height={h} viewBox={`0 0 ${size + 2} ${h}`} aria-hidden="true">
      <circle cx={(size + 2) / 2} cy={2 * step + size / 2} r={size / 2} fill="currentColor" opacity="0.85" />
      <circle cx={(size + 2) / 2} cy={4 * step + size / 2} r={size / 2} fill="currentColor" opacity="0.85" />
    </svg>
  );
}

interface DotCountdownProps {
  targetDate: string; // e.g. '2026-12-25' or ISO
  label?: string;
  framed?: boolean;
  size?: number;
}

export function DotCountdown({ targetDate, label, framed = false, size = 3.1 }: DotCountdownProps) {
  const computeRemaining = () => {
    const targetMs = targetDate.includes('T')
      ? new Date(targetDate).getTime()
      : new Date(`${targetDate}T23:59:00`).getTime();
    const diff = Math.max(0, targetMs - Date.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const min = Math.floor((diff / (1000 * 60)) % 60);
    const sec = Math.floor((diff / 1000) % 60);
    return {
      days: String(Math.min(99, days)).padStart(2, '0'),
      hrs: String(hrs).padStart(2, '0'),
      min: String(min).padStart(2, '0'),
      sec: String(sec).padStart(2, '0'),
      isDone: diff === 0,
    };
  };

  const [time, setTime] = useState(computeRemaining);

  useEffect(() => {
    setTime(computeRemaining());
    const id = window.setInterval(() => setTime(computeRemaining()), 1000);
    return () => window.clearInterval(id);
  }, [targetDate]);

  const content = (
    <div>
      {label && (
        <div style={{ fontSize: '13px', fontWeight: 550, opacity: 0.85, marginBottom: '10px' }}>
          {label}
        </div>
      )}
      <div className="dot-countdown-row" role="timer" aria-label="Countdown">
        <div className="dot-unit">
          <div className="dot-digits">
            <DotDigit char={time.days[0]} size={size} />
            <DotDigit char={time.days[1]} size={size} />
          </div>
          <span className="dot-unit-label">DAYS</span>
        </div>
        <div style={{ alignSelf: 'flex-start' }}>
          <DotColon size={size} />
        </div>
        <div className="dot-unit">
          <div className="dot-digits">
            <DotDigit char={time.hrs[0]} size={size} />
            <DotDigit char={time.hrs[1]} size={size} />
          </div>
          <span className="dot-unit-label">HRS</span>
        </div>
        <div style={{ alignSelf: 'flex-start' }}>
          <DotColon size={size} />
        </div>
        <div className="dot-unit">
          <div className="dot-digits">
            <DotDigit char={time.min[0]} size={size} />
            <DotDigit char={time.min[1]} size={size} />
          </div>
          <span className="dot-unit-label">MIN</span>
        </div>
        <div style={{ alignSelf: 'flex-start' }}>
          <DotColon size={size} />
        </div>
        <div className="dot-unit">
          <div className="dot-digits">
            <DotDigit char={time.sec[0]} size={size} />
            <DotDigit char={time.sec[1]} size={size} />
          </div>
          <span className="dot-unit-label">SEC</span>
        </div>
      </div>
    </div>
  );

  if (framed) {
    return <div className="dot-countdown-frame">{content}</div>;
  }
  return content;
}
