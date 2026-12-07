interface SnowbankProps {
  topColor?: string;
  bottomColor?: string;
  flip?: boolean;
}

export function SnowbankDivider({
  topColor = 'transparent',
  bottomColor = '#efe8da',
  flip = false,
}: SnowbankProps) {
  return (
    <div
      className="snowbank-wrap"
      style={{
        background: topColor,
        transform: flip ? 'scaleX(-1)' : undefined,
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        style={{ width: '100%', height: 'clamp(56px, 7.5vw, 108px)', display: 'block' }}
      >
        <defs>
          <linearGradient id="snowGradTop" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#f3f5f8" />
            <stop offset="100%" stopColor="#dce2ea" />
          </linearGradient>
          <filter id="snowShadow" x="-5%" y="-20%" width="110%" height="140%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#131111" floodOpacity="0.16" />
          </filter>
        </defs>

        {/* Bottom ground fill */}
        <path
          d="M0,62 C180,32 340,76 540,56 C760,34 940,84 1180,46 C1310,28 1390,52 1440,42 L1440,120 L0,120 Z"
          fill={bottomColor}
        />

        {/* Back snow drift */}
        <path
          d="M0,48 C150,24 270,58 450,36 C650,12 820,56 1020,28 C1200,4 1340,40 1440,26 L1440,82 C1260,104 1080,68 890,90 C700,112 520,70 310,94 C160,108 60,78 0,90 Z"
          fill="#e7ecf2"
          opacity="0.88"
        />

        {/* Fluffy main snowbank */}
        <path
          filter="url(#snowShadow)"
          d="M0,56 C120,30 240,60 390,42 C530,24 680,58 840,34 C1000,10 1170,52 1320,28 C1380,18 1418,26 1440,32 L1440,74 C1320,96 1180,64 1040,84 C880,106 720,66 560,88 C390,110 210,72 0,96 Z"
          fill="url(#snowGradTop)"
        />
      </svg>
    </div>
  );
}
