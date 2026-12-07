import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Calendar, Gift, Users, CheckCircle2, Sparkles } from 'lucide-react';
import { api } from '../api';
import { GamePublic, ParticipantPublic } from '../types';
import { PineSprig, WaxSeal } from '../components/Stickers';
import { FairyLights } from '../components/FairyLights';
import { SnowbankDivider } from '../components/SnowbankDivider';
import { DecoratedTree, WavingSanta } from '../components/SantaIllustrations';

interface JoinGamePageProps {
  onEmailActivity: () => void;
}

export function JoinGamePage({ onEmailActivity }: JoinGamePageProps) {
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
  const [joinedInfo, setJoinedInfo] = useState<{
    name: string;
    accessPin: string;
  } | null>(null);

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
  }, [code]);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setSubmitting(true);
    try {
      const res = await api.joinGame(code, { name, email, giftHint });
      setJoinedInfo({ name: res.participant.name, accessPin: res.accessPin });
      onEmailActivity();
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

                  {joinedInfo ? (
                    <div style={{ position: 'relative', zIndex: 2, padding: '10px 0' }}>
                      <div className="pill-badge pill-badge--green" style={{ marginBottom: '12px' }}>
                        <CheckCircle2 size={14} />
                        <span>Confirmation email sent!</span>
                      </div>
                      <h2 className="display" style={{ margin: '0 0 10px', fontSize: '30px' }}>
                        Welcome, {joinedInfo.name}!
                      </h2>
                      <p style={{ margin: '0 0 14px', fontSize: '15px', color: 'var(--ink-2)' }}>
                        You&rsquo;re officially in <strong>{game.name}</strong>. Your personal Access
                        PIN is <strong style={{ color: 'var(--red)' }}>{joinedInfo.accessPin}</strong>{' '}
                        (also saved in your welcome email).
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate(`/game/${game.code}`)}
                        className="btn btn--red"
                      >
                        <span>Enter My Dashboard</span>
                        <span className="btn-icon">
                          <ArrowRight size={16} />
                        </span>
                      </button>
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
                  ) : (
                    <form onSubmit={handleJoin} style={{ position: 'relative', zIndex: 2 }}>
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
