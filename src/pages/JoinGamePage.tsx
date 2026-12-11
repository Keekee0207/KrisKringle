import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Calendar, Gift, Users, CheckCircle2, Sparkles } from 'lucide-react';
import { api } from '../api';
import { AuthUser, GamePublic, ParticipantPublic } from '../types';
import { EmailPasswordAuthForm } from '../components/EmailPasswordAuthForm';
import { PineSprig, WaxSeal } from '../components/Stickers';
import { FairyLights } from '../components/FairyLights';
import { SnowbankDivider } from '../components/SnowbankDivider';
import { DecoratedTree, WavingSanta } from '../components/SantaIllustrations';

interface JoinGamePageProps {
  onEmailActivity: () => void;
  authUser?: AuthUser | null;
  googleClientId?: string | null;
  googleConfigured?: boolean;
  onAuthSuccess?: (user: AuthUser) => void;
}

export function JoinGamePage({
  onEmailActivity,
  authUser = null,
  googleClientId = null,
  googleConfigured = false,
  onAuthSuccess,
}: JoinGamePageProps) {
  const { code = '' } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [game, setGame] = useState<GamePublic | null>(null);
  const [participants, setParticipants] = useState<ParticipantPublic[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [giftHint, setGiftHint] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [joinAsAnother, setJoinAsAnother] = useState(false);

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    api
      .getLobby(code)
      .then((res) => {
        setGame(res.game);
        setParticipants(res.participants);
        setIsAuthenticated(res.isAuthenticated);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Game not found.');
      })
      .finally(() => setLoading(false));
    if (authUser) {
      setName(authUser.name);
      setEmail(authUser.email);
    }
  }, [code, authUser]);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setSubmitting(true);
    try {
      const targetCode = game?.code || code.trim().toUpperCase();
      await api.joinGame(targetCode, { name, email, giftHint });
      onEmailActivity();
      navigate(`/game/${targetCode}`, { replace: true });
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Could not join game.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="ground-red" style={{ padding: '124px 0 88px', minHeight: '78vh', position: 'relative', overflow: 'hidden' }}>
        <FairyLights />
        <div style={{ position: 'absolute', bottom: '-10px', left: '14px', zIndex: 7, pointerEvents: 'none' }}>
          <DecoratedTree size={118} />
        </div>
        <div style={{ position: 'absolute', bottom: '-10px', right: '14px', zIndex: 7, pointerEvents: 'none' }}>
          <DecoratedTree size={126} />
        </div>
        <div className="container" style={{ position: 'relative', zIndex: 10 }}>
          {loading ? (
            <div className="paper-card" style={{ maxWidth: '580px', margin: '0 auto', textAlign: 'center' }}>
              Loading Kris Kringle invitation...
            </div>
          ) : loadError || !game ? (
            <div className="paper-card" style={{ maxWidth: '580px', margin: '0 auto', textAlign: 'center' }}>
              <h1 className="display" style={{ margin: '0 0 10px', fontSize: '34px' }}>
                Invitation not found
              </h1>
              <p style={{ color: 'var(--ink-soft)' }}>{loadError}</p>
              <Link to="/" className="btn btn--red">
                <span>Back to Home</span>
                <span className="btn-icon">
                  <ArrowRight size={16} />
                </span>
              </Link>
            </div>
          ) : (
            <div className="join-grid">
              {/* Left: Group configuration & participant roster */}
              <div>
                <div style={{ marginBottom: '12px' }}>
                  <Link
                    to="/"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 13px',
                      borderRadius: '999px',
                      border: '1px solid rgba(255,253,248,0.28)',
                      background: 'rgba(19,17,17,0.22)',
                      color: '#fffdf8',
                      fontSize: '12.5px',
                      fontWeight: 650,
                    }}
                  >
                    <ArrowLeft size={14} />
                    <span>Back to Home</span>
                  </Link>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <WavingSanta size={120} />
                  <div>
                    <div className="eyebrow" style={{ opacity: 0.85, marginBottom: '6px' }}>
                      SECRET SANTA INVITATION · {game.code}
                    </div>
                    <h1 className="hero-title display" style={{ fontSize: 'clamp(38px, 4.4vw, 64px)', margin: 0 }}>
                      {game.name}
                    </h1>
                  </div>
                </div>
                <p className="hero-subtitle">
                  Organized by <strong>{game.organizerName}</strong>.
                  {game.description ? ` ${game.description}` : ' Join the group before assignments are locked!'}
                </p>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                    gap: '12px',
                    marginBottom: '26px',
                  }}
                >
                  <div
                    style={{
                      background: 'rgba(19,17,17,0.22)',
                      border: '1px solid rgba(255,253,248,0.18)',
                      borderRadius: '16px',
                      padding: '14px 16px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px', opacity: 0.8 }}>
                      <Gift size={14} /> GIFT BUDGET
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 750, marginTop: '4px' }}>
                      {game.currency}{game.budgetMin} – {game.currency}{game.budgetMax}
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'rgba(19,17,17,0.22)',
                      border: '1px solid rgba(255,253,248,0.18)',
                      borderRadius: '16px',
                      padding: '14px 16px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px', opacity: 0.8 }}>
                      <Calendar size={14} /> GAME DATES
                    </div>
                    <div style={{ fontSize: '14px', fontWeight: 650, marginTop: '6px' }}>
                      Starts: {game.startDate}
                      <br />
                      Reveal: {game.exchangeDate}
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'rgba(19,17,17,0.22)',
                      border: '1px solid rgba(255,253,248,0.18)',
                      borderRadius: '16px',
                      padding: '14px 16px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px', opacity: 0.8 }}>
                      <Users size={14} /> PLAYERS JOINED
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 750, marginTop: '4px' }}>
                      {participants.length} {participants.length === 1 ? 'player' : 'players'}
                    </div>
                  </div>
                </div>

                {participants.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {participants.map((p) => (
                      <span
                        key={p.id}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '999px',
                          background: 'rgba(255,253,248,0.14)',
                          border: '1px solid rgba(255,253,248,0.2)',
                          fontSize: '13px',
                          fontWeight: 600,
                        }}
                      >
                        {p.name}
                        {p.isOrganizer ? ' ★' : ''}
                      </span>
                    ))}
                  </div>
                )}

                {isAuthenticated && (
                  <div style={{ marginTop: '22px' }}>
                    <Link to={`/game/${game.code}`} className="btn btn--paper">
                      <span>You&rsquo;re already signed in · Open Dashboard</span>
                      <span className="btn-icon">
                        <ArrowRight size={16} />
                      </span>
                    </Link>
                  </div>
                )}
              </div>

              {/* Right: North Pole Post Registration Card */}
              <div>
                <div className="composer">
                  <WaxSeal className="composer-wax-seal" />
                  <PineSprig className="composer-pine-sprig" />

                  <div className="composer-head">
                    <div className="composer-stamp-title">KRIS KRINGLE · RSVP</div>
                    <div className="composer-date">{game.code}</div>
                  </div>

                  {isAuthenticated && !joinAsAnother ? (
                    <div style={{ position: 'relative', zIndex: 2, padding: '10px 0' }}>
                      <div className="pill-badge pill-badge--green" style={{ marginBottom: '12px' }}>
                        <CheckCircle2 size={14} />
                        <span>Already signed in</span>
                      </div>
                      <h2 className="display" style={{ margin: '0 0 10px', fontSize: '30px' }}>
                        You&rsquo;re already in {game.name}!
                      </h2>
                      <p style={{ margin: '0 0 16px', fontSize: '15px', color: 'var(--ink-2)' }}>
                        Your browser session is already active for this Secret Santa group. Jump
                        straight into the game dashboard.
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
                        <button
                          type="button"
                          onClick={() => navigate(`/game/${game.code}`)}
                          className="btn btn--red"
                        >
                          <span>Enter Game Dashboard</span>
                          <span className="btn-icon">
                            <ArrowRight size={16} />
                          </span>
                        </button>
                        {game.status === 'registration' && (
                          <button
                            type="button"
                            onClick={() => setJoinAsAnother(true)}
                            className="link-btn"
                            style={{ fontSize: '13px', color: 'var(--ink-soft)' }}
                          >
                            Registering a different person? Switch form
                          </button>
                        )}
                      </div>
                    </div>
                  ) : game.status !== 'registration' ? (
                    <div style={{ position: 'relative', zIndex: 2, padding: '14px 0' }}>
                      <div className="pill-badge pill-badge--gold" style={{ marginBottom: '12px' }}>
                        <Sparkles size={13} />
                        <span>Pairings Already Drawn</span>
                      </div>
                      <p style={{ margin: '0 0 16px', fontSize: '15px', color: 'var(--ink-2)' }}>
                        This game has already moved past registration! If you joined earlier, sign
                        in with your email and Access PIN.
                      </p>
                      <Link to={`/login?code=${game.code}`} className="btn btn--red">
                        <span>Sign in to {game.code}</span>
                        <span className="btn-icon">
                          <ArrowRight size={16} />
                        </span>
                      </Link>
                    </div>
                  ) : !authUser ? (
                    <div style={{ position: 'relative', zIndex: 2, padding: '6px 0' }}>
                      <h2 className="display" style={{ margin: '0 0 6px', fontSize: '28px' }}>
                        Register or sign in to join
                      </h2>
                      <p style={{ margin: '0 0 12px', fontSize: '13.5px', color: 'var(--ink-2)', lineHeight: 1.45 }}>
                        Use your mail ID and password so we can send your Secret Santa target and
                        daily mystery tasks straight to your inbox.
                      </p>
                      <EmailPasswordAuthForm
                        defaultMode="register"
                        googleClientId={googleClientId}
                        googleConfigured={googleConfigured}
                        onSuccess={(u) => onAuthSuccess?.(u)}
                      />
                    </div>
                  ) : (
                    <form onSubmit={handleJoin} style={{ position: 'relative', zIndex: 2 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 12px',
                          marginBottom: '10px',
                          borderRadius: '12px',
                          background: 'rgba(22, 101, 52, 0.08)',
                          border: '1px solid rgba(22, 101, 52, 0.18)',
                          fontSize: '13px',
                          fontWeight: 650,
                          color: '#0e5930',
                        }}
                      >
                        Signed in as {authUser.name} ({authUser.email})
                      </div>
                      <div className="ruled-row">
                        <span className="ruled-label">Name</span>
                        <input
                          className="ruled-input is-hand"
                          placeholder="Your full name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                        />
                      </div>

                      <div className="ruled-row">
                        <span className="ruled-label">Email</span>
                        <input
                          type="email"
                          className="ruled-input"
                          placeholder="you@example.com (for daily mystery tasks)"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>

                      <div style={{ marginTop: '6px' }}>
                        <div className="ruled-label" style={{ fontSize: '18px' }}>
                          Wishlist / Gift hints (optional)
                        </div>
                        <textarea
                          className="ruled-textarea"
                          placeholder="Coffee, sci-fi paperbacks, cozy socks, no peanuts..."
                          value={giftHint}
                          onChange={(e) => setGiftHint(e.target.value)}
                        />
                      </div>

                      {joinError && <p className="error-text">{joinError}</p>}

                      <div className="composer-signoff">
                        keep it secret,
                        <br />
                        kris kringle ✴
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                        <button type="submit" className="btn btn--red" disabled={submitting}>
                          <span>{submitting ? 'joining...' : 'join secret santa'}</span>
                          <span className="btn-icon">
                            <ArrowRight size={16} />
                          </span>
                        </button>
                        <Link to={`/login?code=${game.code}`} className="link-btn" style={{ fontSize: '13px', color: 'var(--ink-soft)' }}>
                          Already joined? Sign in
                        </Link>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
      <SnowbankDivider topColor="#c90419" bottomColor="#161312" />
    </div>
  );
}
