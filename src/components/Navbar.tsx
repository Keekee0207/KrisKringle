import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mail, Volume2, VolumeX, ArrowRight, LogOut, UserCheck } from 'lucide-react';
import { AuthUser } from '../types';
import { musicBox } from '../utils/christmasAudio';

interface NavbarProps {
  onOpenMailroom: () => void;
  unreadCount?: number;
  overRedHero?: boolean;
  authUser?: AuthUser | null;
  onLogout?: () => void;
}

export function Navbar({
  onOpenMailroom,
  unreadCount = 0,
  overRedHero = false,
  authUser = null,
  onLogout,
}: NavbarProps) {
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [playing, setPlaying] = useState(musicBox.isPlaying());

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const unsub = musicBox.subscribe((isPlaying) => {
      setPlaying(isPlaying);
    });

    if (!musicBox.isPlaying() && !musicBox.wasManuallyPaused()) {
      musicBox.start();
    }
    const unlock = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.('.audio-pill, .santa-swing-wrap')) {
        if (!musicBox.isPlaying() && !musicBox.wasManuallyPaused()) {
          musicBox.start();
        }
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    return () => {
      unsub();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const togglePlay = () => {
    const next = musicBox.toggle();
    setPlaying(next);
  };

  const navClass =
    overRedHero && !scrolled ? 'site-nav is-over-red' : 'site-nav is-scrolled';

  return (
    <nav className={navClass} aria-label="Main">
      <div className="container nav-inner">
        <Link to="/" className="brand-mark" style={{ gap: '10px' }}>
          <img
            src="/logo-kris-kringle.png"
            alt="Kris Kringle logo"
            style={{
              width: '42px',
              height: '42px',
              objectFit: 'contain',
              filter: 'drop-shadow(0 3px 8px rgba(19, 17, 17, 0.28))',
            }}
          />
          <span>kriskringle.</span>
        </Link>

        <div className="nav-actions">
          {/* Simple Sound On / Sound Off toggle */}
          <button
            type="button"
            onClick={togglePlay}
            className="audio-pill"
            aria-pressed={playing}
            title={playing ? 'Turn sound off' : 'Turn sound on'}
          >
            {playing ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{playing ? 'Sound On' : 'Sound Off'}</span>
            <span className={`eq-bars ${playing ? 'is-playing' : ''}`} aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>

          {authUser && (
            <button
              type="button"
              onClick={onOpenMailroom}
              className={`btn btn--small ${overRedHero && !scrolled ? 'btn--ghost' : 'btn--ghost'}`}
              title="Inspect delivered & simulated emails in the Kris Kringle Mailroom"
            >
              <Mail size={15} />
              <span>mailroom</span>
              {unreadCount > 0 && (
                <span
                  style={{
                    background: 'var(--red)',
                    color: 'var(--white)',
                    borderRadius: '999px',
                    padding: '1px 7px',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          )}

          {location.pathname !== '/login' && (
            <Link to="/login" className="btn btn--small btn--ghost">
              my games
            </Link>
          )}

          {authUser ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '4px 10px 4px 5px',
                borderRadius: '999px',
                background: 'rgba(255, 253, 248, 0.16)',
                border: '1px solid rgba(255, 253, 248, 0.28)',
                color: overRedHero && !scrolled ? '#fffdf8' : 'var(--ink)',
              }}
              title={`Signed in as ${authUser.email}`}
            >
              {authUser.picture ? (
                <img
                  src={authUser.picture}
                  alt={authUser.name}
                  referrerPolicy="no-referrer"
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '999px',
                    objectFit: 'cover',
                  }}
                />
              ) : (
                <span
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '999px',
                    background: 'var(--red)',
                    color: '#fff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                >
                  <UserCheck size={14} />
                </span>
              )}
              <span style={{ fontSize: '13px', fontWeight: 650, maxWidth: '130px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {authUser.name}
              </span>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '2px',
                    opacity: 0.8,
                  }}
                >
                  <LogOut size={14} />
                </button>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn btn--small btn--ghost">
              sign in
            </Link>
          )}

          {location.pathname === '/' ? (
            <a href="#hero-composer" className="btn btn--small btn--paper">
              <span>create game</span>
              <span className="btn-icon">
                <ArrowRight size={15} />
              </span>
            </a>
          ) : (
            <Link to="/" className="btn btn--small btn--ink">
              <span>new game</span>
              <span className="btn-icon">
                <ArrowRight size={15} />
              </span>
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
