import { Link } from 'react-router-dom';

interface FooterProps {
  onOpenMailroom: () => void;
  showMailroom?: boolean;
}

export function Footer({ onOpenMailroom, showMailroom = false }: FooterProps) {
  return (
    <footer className="ground-ink" style={{ padding: '56px 0 44px' }}>
      <div className="container">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '24px',
          }}
        >
          <div style={{ maxWidth: '520px' }}>
            <div className="brand-mark" style={{ marginBottom: '12px', gap: '10px' }}>
              <img
                src="/logo-kris-kringle.png"
                alt="Kris Kringle logo"
                style={{
                  width: '44px',
                  height: '44px',
                  objectFit: 'contain',
                  filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.45))',
                }}
              />
              <span>kriskringle.</span>
            </div>
            <p style={{ margin: '0 0 8px', fontSize: '13px', color: 'rgba(255,253,248,0.68)' }}>
              Holiday soundtrack &amp; interactive sound controls available in the top bar.
            </p>
            <p style={{ margin: 0, fontSize: '16px', color: 'rgba(255,253,248,0.9)' }}>
              multi-day secret santa gift exchanges, daily mystery tasks &amp; grand reveal.
            </p>
          </div>

          <nav aria-label="Footer" style={{ display: 'flex', gap: '22px', flexWrap: 'wrap' }}>
            <Link to="/" className="link-btn" style={{ fontSize: '15px' }}>
              create a game
            </Link>
            <Link to="/login" className="link-btn" style={{ fontSize: '15px' }}>
              sign in / join
            </Link>
            {showMailroom && (
              <button type="button" onClick={onOpenMailroom} className="link-btn" style={{ fontSize: '15px' }}>
                kris kringle mailroom
              </button>
            )}
          </nav>
        </div>
      </div>
    </footer>
  );
}
