export function GlobeMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="#8cb6d9" stroke="#131111" strokeWidth="1.4" />
      <path
        d="M9 12c2-3 7-4 10-1 2 2 1 5-1 7-2 2-5 1-6 4-1 2-4 1-5-1-2-3 0-7 2-9z"
        fill="#4f7c58"
      />
      <path d="M19 8c3 1 6 4 6 8 0 3-2 6-5 7-1-3 0-6-2-8-1-2 0-5 1-7z" fill="#5e8c66" />
      <circle cx="13" cy="15" r="1.1" fill="#131111" />
      <circle cx="19" cy="15" r="1.1" fill="#131111" />
      <path d="M14.2 17.5c1 1 2.6 1 3.6 0" fill="none" stroke="#131111" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function TreeBulletIcon() {
  return (
    <img
      src="/festive/christmas-tree.png"
      alt=""
      aria-hidden="true"
      style={{ width: '22px', height: '30px', objectFit: 'contain', flex: 'none' }}
    />
  );
}

export function WaxSeal({ className = '', size = 68 }: { className?: string; size?: number }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="waxGrad" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#e52438" />
          <stop offset="55%" stopColor="#b90618" />
          <stop offset="100%" stopColor="#72030e" />
        </radialGradient>
      </defs>
      {/* Organic melted wax border */}
      <path
        d="M50,6 C62,5 70,12 79,16 C88,20 93,31 92,42 C96,52 91,64 85,73 C80,83 68,90 57,91 C46,96 34,90 25,84 C15,79 9,67 9,56 C5,45 10,33 16,24 C22,13 36,7 50,6 Z"
        fill="url(#waxGrad)"
      />
      {/* Inner pressed rim */}
      <circle cx="50" cy="50" r="30" fill="#a20515" stroke="#df3245" strokeWidth="2.5" opacity="0.9" />
      {/* Embossed North Star */}
      <path
        d="M50 26 L56 43 L74 44 L59 55 L64 72 L50 61 L36 72 L41 55 L26 44 L44 43 Z"
        fill="#c90b1f"
        stroke="#7e0310"
        strokeWidth="1.5"
      />
      <path
        d="M50 30 L54 44 L69 45 L57 54 L61 68 L50 59 L39 68 L43 54 L31 45 L46 44 Z"
        fill="#d9192e"
        opacity="0.65"
      />
    </svg>
  );
}

export function PineSprig({ className = '' }: { className?: string }) {
  return (
    <img
      src="/festive/holly-sprig.png"
      alt=""
      aria-hidden="true"
      className={className}
      style={{ height: 'auto', userSelect: 'none' }}
      draggable={false}
    />
  );
}

export function JingleBellsBadge() {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="12" cy="19" r="7" fill="#d9a13b" stroke="#7d530f" strokeWidth="1.2" />
      <circle cx="21" cy="17" r="6.5" fill="#e6b84d" stroke="#7d530f" strokeWidth="1.2" />
      <path d="M9 11 Q16 4 23 11" fill="none" stroke="#c90419" strokeWidth="3" strokeLinecap="round" />
      <circle cx="16" cy="8" r="2.6" fill="#c90419" />
      <circle cx="11" cy="21" r="1.2" fill="#5c3a04" />
      <circle cx="20" cy="19" r="1.2" fill="#5c3a04" />
    </svg>
  );
}

/* Storybook festive gift stickers matching Santa & Christmas tree style */
export function StickerWriteLetter() {
  return (
    <img
      src="/festive/step-1.png"
      alt="Wrapped Christmas gifts with holly and sleigh bells"
      style={{ width: '154px', height: 'auto', userSelect: 'none' }}
      draggable={false}
    />
  );
}

export function StickerRunningElf() {
  return (
    <img
      src="/festive/step-2.png"
      alt="Secret Santa holding a mystery gift tag and hiding a present"
      style={{ width: '138px', height: 'auto', userSelect: 'none' }}
      draggable={false}
    />
  );
}

export function StickerJoyfulReveal() {
  return (
    <img
      src="/festive/step-3.png"
      alt="Joyful friend opening a glowing Secret Santa gift box"
      style={{ width: '112px', height: 'auto', userSelect: 'none' }}
      draggable={false}
    />
  );
}

export function StickerPassingLetter() {
  return (
    <div className="halftone-photo-frame" style={{ width: '210px', transform: 'rotate(-5deg)' }}>
      <svg viewBox="0 0 200 160" width="100%" aria-hidden="true">
        <defs>
          <pattern id="htPass" width="4" height="4" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1" fill="#131111" opacity="0.24" />
          </pattern>
        </defs>
        <rect width="200" height="160" fill="#2b2622" />
        <rect width="200" height="160" fill="url(#htPass)" />
        {/* Left suit sleeve & hand passing card */}
        <path d="M0,45 L62,62 L56,88 L0,78 Z" fill="#191614" />
        <path d="M56,64 C72,62 84,68 86,78 C84,86 70,88 54,84 Z" fill="#d8cfc1" />
        {/* White envelope */}
        <polygon points="74,64 136,52 146,84 82,96" fill="#f3ede2" stroke="#131111" strokeWidth="1.5" />
        {/* Right reaching hand */}
        <path d="M200,98 L142,88 L138,108 L200,124 Z" fill="#191614" />
        <path d="M144,88 C126,86 114,94 114,102 C118,110 132,110 148,106 Z" fill="#d8cfc1" />
      </svg>
    </div>
  );
}

export function StickerSantaGift() {
  return (
    <svg width="260" height="290" viewBox="0 0 260 290" aria-hidden="true" style={{ filter: 'drop-shadow(0 20px 32px rgba(30,0,4,0.45))' }}>
      {/* White die-cut sticker outline */}
      <g stroke="#fffdf8" strokeWidth="18" strokeLinejoin="round" strokeLinecap="round" fill="#fffdf8">
        <path d="M128 24 C162 24 192 50 198 84 C204 106 196 128 184 142 L208 268 L52 268 L62 178 L34 150 L48 106 L82 118 C82 70 100 24 128 24 Z" />
      </g>
      {/* Suit & shoulders */}
      <path d="M56 268 L74 176 C92 162 168 162 186 176 L204 268 Z" fill="#3a3632" stroke="#131111" strokeWidth="2.5" />
      {/* White shirt collar & tie */}
      <polygon points="116,166 144,166 130,204" fill="#f4efe6" />
      <polygon points="126,178 134,178 138,242 130,256 122,242" fill="#191716" />
      {/* Smiling face */}
      <ellipse cx="132" cy="116" rx="34" ry="42" fill="#ded5c6" stroke="#131111" strokeWidth="2" />
      <path d="M116 112 Q121 108 126 112 M139 112 Q144 108 149 112" fill="none" stroke="#131111" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M118 130 Q132 144 147 128 Z" fill="#fffdf8" stroke="#131111" strokeWidth="1.8" />
      {/* Santa hat */}
      <path d="M96 86 C98 42 156 24 186 58 C196 72 198 104 190 120 L176 114 C180 94 174 78 158 78 L98 90 Z" fill="#c90419" stroke="#131111" strokeWidth="2" />
      <circle cx="186" cy="126" r="12" fill="#fffdf8" stroke="#131111" strokeWidth="1.5" />
      <path d="M92 84 C118 72 152 72 172 86 C174 96 168 102 158 100 C136 94 112 94 94 100 Z" fill="#fffdf8" stroke="#131111" strokeWidth="1.8" />
      {/* Hand holding wrapped gift */}
      <g transform="rotate(-12 62 146)">
        <rect x="34" y="122" width="54" height="50" rx="4" fill="#d9cfc0" stroke="#131111" strokeWidth="2.2" />
        <rect x="56" y="122" width="10" height="50" fill="#c90419" />
        <rect x="34" y="142" width="54" height="10" fill="#c90419" />
        <path d="M61 122 C50 108 42 118 56 122 C66 108 78 118 61 122 Z" fill="none" stroke="#c90419" strokeWidth="3.5" />
      </g>
      <path d="M50 174 C56 166 78 168 82 180 L74 214 L46 206 Z" fill="#ded5c6" stroke="#131111" strokeWidth="2" />
    </svg>
  );
}
