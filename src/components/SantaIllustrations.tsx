export function SwingingSanta({ onClick }: { onClick?: () => void }) {
  return (
    <div
      className="santa-swing-wrap"
      onClick={onClick}
      title="Ho ho ho! Click Santa to toggle festive music"
      style={{
        cursor: onClick ? 'pointer' : 'default',
        width: '235px',
        userSelect: 'none',
      }}
    >
      <img
        src="/santa/santa-swing.png"
        alt="Santa Claus swinging on a rope holding a gift"
        style={{
          width: '100%',
          height: 'auto',
          filter: 'drop-shadow(0 18px 26px rgba(25, 0, 5, 0.42))',
        }}
        draggable={false}
      />
    </div>
  );
}

export function JumpingSanta({ size = 195 }: { size?: number }) {
  return (
    <div className="santa-jump-wrap" aria-hidden="true" style={{ width: `${size}px`, position: 'relative' }}>
      <div className="santa-jump-body">
        <img
          src="/santa/santa-jump.png"
          alt="Joyful jumping Santa Claus"
          style={{
            width: '100%',
            height: 'auto',
            filter: 'drop-shadow(0 14px 20px rgba(19, 17, 17, 0.25))',
          }}
          draggable={false}
        />
      </div>
      <div
        className="santa-jump-shadow"
        style={{
          width: '62%',
          height: '16px',
          margin: '2px auto 0',
          borderRadius: '50%',
          background: 'rgba(19, 17, 17, 0.22)',
        }}
      />
    </div>
  );
}

export function WavingSanta({ size = 240 }: { size?: number }) {
  return (
    <div className="santa-wave-wrap" aria-hidden="true" style={{ width: `${size}px` }}>
      <img
        src="/santa/santa-wave.png"
        alt="Friendly waving Santa Claus"
        style={{
          width: '100%',
          height: 'auto',
          filter: 'drop-shadow(0 18px 28px rgba(25, 0, 5, 0.38))',
        }}
        draggable={false}
      />
    </div>
  );
}

export function SecretSantaShh({ size = 210 }: { size?: number }) {
  return (
    <div className="santa-secret-wrap" aria-hidden="true" style={{ width: `${size}px` }}>
      <img
        src="/santa/santa-secret.png"
        alt="Santa Claus holding a wrapped Christmas gift with finger to lips"
        style={{
          width: '100%',
          height: 'auto',
          filter: 'drop-shadow(0 18px 30px rgba(0, 0, 0, 0.45))',
        }}
        draggable={false}
      />
    </div>
  );
}

export function DeliveringSanta({ size = 210 }: { size?: number }) {
  return (
    <div className="santa-deliver-wrap" aria-hidden="true" style={{ width: `${size}px` }}>
      <img
        src="/santa/santa-deliver.png"
        alt="Santa Claus carrying a stack of colorful wrapped Christmas gifts"
        style={{
          width: '100%',
          height: 'auto',
          filter: 'drop-shadow(0 16px 24px rgba(19, 17, 17, 0.24))',
        }}
        draggable={false}
      />
    </div>
  );
}

export function DecoratedTree({ size = 180 }: { size?: number }) {
  return (
    <img
      src="/festive/christmas-tree.png"
      alt="Snow-covered decorated Christmas tree"
      className="festive-tree"
      style={{
        width: `${size}px`,
        height: 'auto',
        filter: 'drop-shadow(0 14px 22px rgba(19, 17, 17, 0.28))',
        userSelect: 'none',
      }}
      draggable={false}
    />
  );
}

export function SnowmanBuddy({ size = 88, variant = 1 }: { size?: number; variant?: 1 | 2 | 3 }) {
  return (
    <img
      src={`/festive/snowman-${variant}.png`}
      alt="Cute winter snowman"
      className="snowman-bob"
      style={{
        width: `${size}px`,
        height: 'auto',
        filter: 'drop-shadow(0 12px 18px rgba(19, 17, 17, 0.28))',
        userSelect: 'none',
      }}
      draggable={false}
    />
  );
}

export function HangingSnowflakes() {
  const flakes = [
    { left: '6%', height: 68, size: 32, delay: '0s' },
    { left: '19%', height: 112, size: 24, delay: '0.8s' },
    { left: '78%', height: 90, size: 28, delay: '0.4s' },
    { left: '91%', height: 132, size: 36, delay: '1.2s' },
  ];

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '190px',
        pointerEvents: 'none',
        zIndex: 8,
        overflow: 'hidden',
      }}
      aria-hidden="true"
    >
      {flakes.map((f, i) => (
        <div
          key={i}
          className="hanging-flake"
          style={{
            position: 'absolute',
            left: f.left,
            top: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            animationDelay: f.delay,
          }}
        >
          <div style={{ width: '1px', height: `${f.height}px`, background: 'rgba(255,253,248,0.35)' }} />
          <svg width={f.size} height={f.size} viewBox="0 0 32 32" opacity="0.48">
            <g stroke="#fffdf8" strokeWidth="1.8" strokeLinecap="round">
              <line x1="16" y1="2" x2="16" y2="30" />
              <line x1="2" y1="16" x2="30" y2="16" />
              <line x1="6" y1="6" x2="26" y2="26" />
              <line x1="26" y1="6" x2="6" y2="26" />
              <path d="M12,6 L16,10 L20,6 M12,26 L16,22 L20,26 M6,12 L10,16 L6,20 M26,12 L22,16 L26,20" fill="none" />
            </g>
          </svg>
        </div>
      ))}
    </div>
  );
}
