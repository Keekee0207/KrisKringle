import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, KeyRound, Mail, Sparkles } from 'lucide-react';
import { api } from '../api';
import { AuthUser } from '../types';
import { EmailPasswordAuthForm } from '../components/EmailPasswordAuthForm';
import { SnowbankDivider } from '../components/SnowbankDivider';
import { WaxSeal } from '../components/Stickers';

interface LoginPageProps {
  onEmailActivity: () => void;
  authUser?: AuthUser | null;
  googleClientId?: string | null;
  googleConfigured?: boolean;
  onAuthSuccess?: (user: AuthUser) => void;
  onLogout?: () => void;
}

export function LoginPage({
  onEmailActivity,
  authUser = null,
  googleClientId = null,
  googleConfigured = false,
  onAuthSuccess,
  onLogout,
}: LoginPageProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [gameCode, setGameCode] = useState(searchParams.get('code') || '');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [myGames, setMyGames] = useState<
    Array<{ code: string; name: string; status: string; exchangeDate: string; budget: string; role: string }>
  >([]);

  useEffect(() => {
    api
      .getMyGames()
      .then((res) => setMyGames(res.games))
      .catch(() => {});
  }, [authUser]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api.login({ gameCode, email, pin });
      navigate(`/game/${encodeURIComponent(res.gameCode || gameCode.trim().toUpperCase())}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendPin = async () => {
    setError('');
    setNotice('');
    if (!gameCode.trim() || !email.trim()) {
      setError('Enter both your Game Code and Email to receive a sign-in link.');
      return;
    }
    setLoading(true);
    try {
      await api.login({ gameCode, email, sendPinEmail: true });
      setNotice('Sign-in link & PIN sent! Check your email or open the Mailroom.');
      onEmailActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send sign-in link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <section className="ground-paper" style={{ padding: '124px 0 88px', minHeight: '80vh' }}>
        <div className="container" style={{ maxWidth: '960px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              className="btn btn--small btn--ghost"
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
            {myGames.length > 0 && (
              <Link to={`/game/${myGames[0].code}`} className="btn btn--small btn--red">
                <ArrowLeft size={14} />
                <span>Return to {myGames[0].name} Dashboard</span>
              </Link>
            )}
          </div>
          <div style={{ marginBottom: '34px', display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <img
              src="/logo-kris-kringle.png"
              alt="Kris Kringle logo"
              style={{
                width: '62px',
                height: '62px',
                objectFit: 'contain',
                filter: 'drop-shadow(0 6px 14px rgba(19, 17, 17, 0.2))',
              }}
            />
            <div>
              <div className="eyebrow" style={{ color: 'var(--red)', marginBottom: '6px' }}>
                CENTRALIZED PARTICIPANT PORTAL
              </div>
              <h1 className="display" style={{ margin: 0, fontSize: 'clamp(40px, 5vw, 62px)' }}>
                my games <span className="display-thin">&amp; secret login</span>
              </h1>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              gap: '28px',
              alignItems: 'start',
            }}
          >
            {/* Left: Sign in to any game */}
            <div className="composer is-flat">
              <WaxSeal className="composer-wax-seal" />
              <div className="composer-head">
                <span className="composer-stamp-title">PARTICIPANT SIGN IN</span>
                <span className="composer-date">Private Access</span>
              </div>

              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  paddingBottom: '14px',
                  marginBottom: '14px',
                  borderBottom: '1px dashed rgba(19, 17, 17, 0.16)',
                }}
              >
                {authUser ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: 'rgba(22, 101, 52, 0.08)',
                      border: '1px solid rgba(22, 101, 52, 0.18)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#0e5930' }}>
                        Signed in as {authUser.name}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                        {authUser.email}
                      </div>
                    </div>
                    {onLogout && (
                      <button
                        type="button"
                        onClick={onLogout}
                        className="btn btn--ghost"
                        style={{ padding: '6px 10px', fontSize: '12px' }}
                      >
                        Sign out
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: '13px', color: 'var(--ink-2)', fontWeight: 600, marginBottom: '10px' }}>
                      Sign in or register with your mail ID and password to view all your games:
                    </div>
                    <EmailPasswordAuthForm
                      defaultMode="signin"
                      googleClientId={googleClientId}
                      googleConfigured={googleConfigured}
                      onSuccess={(u) => onAuthSuccess?.(u)}
                    />
                  </div>
                )}
              </div>

              <form onSubmit={handleLogin} style={{ position: 'relative', zIndex: 2 }}>
                <div className="ruled-row">
                  <span className="ruled-label">Code</span>
                  <input
                    className="ruled-input"
                    placeholder="KRIS-XXXX"
                    value={gameCode}
                    onChange={(e) => setGameCode(e.target.value)}
                    required
                  />
                </div>
                <div className="ruled-row">
                  <span className="ruled-label">Email</span>
                  <input
                    type="email"
                    className="ruled-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="ruled-row">
                  <span className="ruled-label">PIN</span>
                  <input
                    className="ruled-input"
                    placeholder="6-character Access PIN"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                  />
                </div>

                {error && <p className="error-text">{error}</p>}
                {notice && (
                  <p style={{ color: '#0e5930', fontSize: '14px', fontWeight: 600 }}>{notice}</p>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '18px' }}>
                  <button type="submit" className="btn btn--red" disabled={loading}>
                    <KeyRound size={15} />
                    <span>{loading ? 'verifying...' : 'open dashboard'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={handleSendPin}
                    disabled={loading}
                  >
                    <Mail size={15} />
                    <span>email me my PIN</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Right: Active games in this browser */}
            <div className="paper-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <Sparkles size={18} color="var(--red)" />
                <h2 className="display" style={{ margin: 0, fontSize: '26px' }}>
                  Active in This Browser
                </h2>
              </div>

              {myGames.length === 0 ? (
                <div style={{ color: 'var(--ink-soft)', fontSize: '15px' }}>
                  <p style={{ margin: '0 0 16px' }}>
                    You haven&rsquo;t signed into any Kris Kringle groups on this browser yet.
                  </p>
                  <Link to="/" className="btn btn--ink btn--small">
                    <span>Create or Join a Game</span>
                    <span className="btn-icon">
                      <ArrowRight size={14} />
                    </span>
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {myGames.map((g) => (
                    <Link
                      key={g.code}
                      to={`/game/${g.code}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '14px 16px',
                        borderRadius: '14px',
                        border: '1.5px solid var(--paper-3)',
                        background: 'var(--paper)',
                        textDecoration: 'none',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 750, fontSize: '16px' }}>{g.name}</div>
                        <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                          {g.code} · {g.role} · Budget {g.budget} · Reveal {g.exchangeDate}
                        </div>
                      </div>
                      <span className="pill-badge pill-badge--red">{g.status}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
      <SnowbankDivider topColor="#efe8da" bottomColor="#161312" />
    </div>
  );
}
