import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Copy, Mail, Sparkles } from 'lucide-react';
import { api } from '../api';
import { AuthUser } from '../types';
import { EmailPasswordAuthForm } from '../components/EmailPasswordAuthForm';
import { FairyLights } from '../components/FairyLights';
import { DotCountdown } from '../components/DotCountdown';
import { SnowbankDivider } from '../components/SnowbankDivider';
import {
  PineSprig,
  StickerJoyfulReveal,
  StickerRunningElf,
  StickerWriteLetter,
  TreeBulletIcon,
  WaxSeal,
} from '../components/Stickers';
import {
  DecoratedTree,
  DeliveringSanta,
  HangingSnowflakes,
  JumpingSanta,
  SecretSantaShh,
  SnowmanBuddy,
  SwingingSanta,
  WavingSanta,
} from '../components/SantaIllustrations';
import { musicBox } from '../utils/christmasAudio';

interface LandingPageProps {
  onEmailActivity: () => void;
  authUser?: AuthUser | null;
  googleClientId?: string | null;
  googleConfigured?: boolean;
  onAuthSuccess?: (user: AuthUser) => void;
  onLogout?: () => void;
}

export function LandingPage({
  onEmailActivity,
  authUser = null,
  googleClientId = null,
  googleConfigured = false,
  onAuthSuccess,
  onLogout,
}: LandingPageProps) {
  const navigate = useNavigate();
  const year = new Date().getFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);
  const exchangeDefault = `${year}-12-25`;
  const prettyDate = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
  });

  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [groupName, setGroupName] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [creatorEmail, setCreatorEmail] = useState('');
  const [creatorParticipates, setCreatorParticipates] = useState(true);
  const [currency, setCurrency] = useState('$');
  const [budgetMin, setBudgetMin] = useState(15);
  const [budgetMax, setBudgetMax] = useState(35);
  const [startDate, setStartDate] = useState(todayIso);
  const [exchangeDate, setExchangeDate] = useState(exchangeDefault);

  const [joinCode, setJoinCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState<{
    code: string;
    name: string;
    inviteUrl: string;
    accessPin: string;
  } | null>(null);
  const [copiedItem, setCopiedItem] = useState<string | null>(null);
  const [stats, setStats] = useState<{ gamesCount: number; tasksCount: number } | null>(null);
  const [myGames, setMyGames] = useState<
    Array<{
      code: string;
      name: string;
      status: string;
      exchangeDate: string;
      budget: string;
      role: string;
    }>
  >(() => api.getCachedMyGames()?.games || []);

  const refreshHomeData = () => {
    api
      .getStats()
      .then((s) => setStats({ gamesCount: s.gamesCount, tasksCount: s.tasksCount }))
      .catch(() => {});
    api
      .getMyGames()
      .then((res) => setMyGames(res.games || []))
      .catch(() => {});
  };

  useEffect(() => {
    refreshHomeData();
    if (authUser) {
      setCreatorName(authUser.name);
      setCreatorEmail(authUser.email);
    } else {
      setCreatorName('');
      setCreatorEmail('');
      setCreatedResult(null);
    }
  }, [authUser]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.createGame({
        groupName,
        creatorName,
        creatorEmail,
        creatorParticipates,
        currency,
        budgetMin,
        budgetMax,
        startDate,
        exchangeDate,
      });
      const liveOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const liveInviteUrl = liveOrigin ? `${liveOrigin}/join/${res.game.code}` : res.inviteUrl;
      setCreatedResult({
        code: res.game.code,
        name: res.game.name,
        inviteUrl: liveInviteUrl,
        accessPin: res.accessPin,
      });
      refreshHomeData();
      onEmailActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create game.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinLookup = (e: FormEvent) => {
    e.preventDefault();
    const raw = joinCode.trim();
    if (!raw) {
      setError('Enter an invitation code like KRIS-7X4M.');
      return;
    }
    const codeMatch = raw.toUpperCase().match(/KRIS-[A-Z0-9]+/);
    const cleaned = codeMatch
      ? codeMatch[0]
      : raw
          .replace(/^https?:\/\/[^/]+\/join\//i, '')
          .split(/[\s?#]/)[0]
          .toUpperCase();
    if (!cleaned) {
      setError('Enter a valid invitation code like KRIS-7X4M.');
      return;
    }
    navigate(`/join/${encodeURIComponent(cleaned)}`);
  };

  const copyText = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedItem(id);
    setTimeout(() => setCopiedItem((prev) => (prev === id ? null : prev)), 2000);
  };

  return (
    <div>
      {/* HERO SECTION (Crimson Paper Ground) */}
      <header className="ground-red hero-section">
        <FairyLights />
        <HangingSnowflakes />

        {/* Left & Right Decorated Trees anchored on Hero snowbank */}
        <div
          style={{
            position: 'absolute',
            bottom: '-12px',
            left: '14px',
            zIndex: 7,
            pointerEvents: 'none',
            opacity: 0.96,
          }}
        >
          <DecoratedTree size={128} />
        </div>
        <div
          style={{
            position: 'absolute',
            bottom: '-12px',
            right: '14px',
            zIndex: 7,
            pointerEvents: 'none',
            opacity: 0.96,
          }}
        >
          <DecoratedTree size={136} />
        </div>

        <div className="container" style={{ position: 'relative', zIndex: 10 }}>
          <div className="hero-grid">
            {/* Left Copy & Countdown */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <img
                  src="/logo-kris-kringle.png"
                  alt="Kris Kringle Secret Santa"
                  style={{
                    width: '68px',
                    height: '68px',
                    objectFit: 'contain',
                    filter: 'drop-shadow(0 10px 18px rgba(25, 0, 5, 0.38))',
                  }}
                />
                <div className="snow-badge-pop">
                  ❄ HO HO HO · KRIS KRINGLE SECRET SANTA
                </div>
              </div>
              <h1 className="hero-title display">
                become the secret santa{' '}
                <span className="display-thin">of</span>{' '}
                <span className="display-thin">anyone</span> in your circle
              </h1>

              <p className="hero-subtitle">
                Create a Kris Kringle group, invite friends or colleagues, pair everyone secretly,
                and send daily anonymous challenges through email until the grand gift reveal.
              </p>

              <ul className="hero-bullets">
                <li>
                  <TreeBulletIcon />
                  <span>Anyone in your group, any inbox — creator can play too</span>
                </li>
                <li>
                  <TreeBulletIcon />
                  <span>Daily tasks &amp; clues sent by us, never revealing your email</span>
                </li>
                <li>
                  <TreeBulletIcon />
                  <span>Guess your Secret Santa &amp; reveal on gift exchange day</span>
                </li>
              </ul>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '24px' }}>
                <DotCountdown
                  targetDate={exchangeDefault}
                  label="Until Christmas Gift Exchange (25 December)"
                />
                {stats && (stats.gamesCount > 0 || stats.tasksCount > 0) && (
                  <div style={{ fontSize: '13px', opacity: 0.85, paddingBottom: '4px' }}>
                    <strong>{stats.gamesCount}</strong> games active ·{' '}
                    <strong>{stats.tasksCount}</strong> mystery tasks delivered
                  </div>
                )}
              </div>
            </div>

            {/* Center: Animated Swinging Santa suspended from the garland */}
            <div className="hero-santa-col">
              <SwingingSanta onClick={() => musicBox.toggle()} />
            </div>

            {/* Right Card Composer */}
            <div id="hero-composer">
              {myGames.length > 0 && !createdResult && (
                <div
                  style={{
                    background: 'var(--paper)',
                    color: 'var(--ink)',
                    borderRadius: '18px',
                    padding: '14px 16px',
                    marginBottom: '14px',
                    boxShadow: '0 14px 30px rgba(0,0,0,0.18)',
                    border: '1px solid rgba(19,17,17,0.08)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '8px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 750,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        color: 'var(--red)',
                      }}
                    >
                      Your Active Games ({myGames.length})
                    </span>
                    <Link to="/login" style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                      Switch account
                    </Link>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {myGames.map((g) => (
                      <div
                        key={g.code}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '12px',
                          background: 'rgba(19,17,17,0.04)',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--ink)' }}>
                            {g.name}{' '}
                            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--red)' }}>
                              {g.code}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                            {g.role} · {g.status} · Reveal {g.exchangeDate}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn--ghost"
                            style={{ padding: '6px 10px', fontSize: '12px' }}
                            onClick={() => copyText(g.code, `my-${g.code}`)}
                          >
                            {copiedItem === `my-${g.code}` ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedItem === `my-${g.code}` ? 'Copied' : 'Code'}</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn--red"
                            style={{ padding: '6px 12px', fontSize: '12.5px' }}
                            onClick={() => navigate(`/game/${g.code}`)}
                          >
                            <span>Open</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="composer">
                <WaxSeal className="composer-wax-seal" />
                <PineSprig className="composer-pine-sprig" />

                <div className="composer-head">
                  <div>
                    <div className="composer-stamp-title">KRIS KRINGLE · SECRET SANTA</div>
                    <div style={{ display: 'flex', gap: '12px', marginTop: '4px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('create');
                          setError('');
                        }}
                        style={{
                          border: 0,
                          background: 'none',
                          padding: 0,
                          fontSize: '13px',
                          fontWeight: mode === 'create' ? 750 : 500,
                          color: mode === 'create' ? 'var(--red)' : 'var(--ink-soft)',
                          textDecoration: mode === 'create' ? 'underline' : 'none',
                          textUnderlineOffset: '4px',
                        }}
                      >
                        Create a game
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('join');
                          setError('');
                        }}
                        style={{
                          border: 0,
                          background: 'none',
                          padding: 0,
                          fontSize: '13px',
                          fontWeight: mode === 'join' ? 750 : 500,
                          color: mode === 'join' ? 'var(--red)' : 'var(--ink-soft)',
                          textDecoration: mode === 'join' ? 'underline' : 'none',
                          textUnderlineOffset: '4px',
                        }}
                      >
                        Have a game code?
                      </button>
                    </div>
                  </div>
                  <div className="composer-date">{prettyDate}</div>
                </div>

                {authUser && !createdResult && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '8px 12px',
                      marginBottom: '12px',
                      borderRadius: '12px',
                      background: 'rgba(22, 101, 52, 0.08)',
                      border: '1px solid rgba(22, 101, 52, 0.18)',
                      position: 'relative',
                      zIndex: 2,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      {authUser.picture && (
                        <img
                          src={authUser.picture}
                          alt={authUser.name}
                          referrerPolicy="no-referrer"
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '999px',
                            objectFit: 'cover',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: '#0e5930' }}>
                          Welcome, {authUser.name}
                        </div>
                        <div
                          style={{
                            fontSize: '11.5px',
                            color: 'var(--ink-soft)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {authUser.email}
                        </div>
                      </div>
                    </div>
                    {onLogout && (
                      <button
                        type="button"
                        onClick={onLogout}
                        className="link-btn"
                        style={{ fontSize: '12px', color: 'var(--ink-soft)', flexShrink: 0 }}
                      >
                        Sign out
                      </button>
                    )}
                  </div>
                )}

                {createdResult ? (
                  <div style={{ position: 'relative', zIndex: 2, padding: '8px 0 6px' }}>
                    <div className="pill-badge pill-badge--green" style={{ marginBottom: '12px' }}>
                      <Sparkles size={13} />
                      <span>Group created &amp; confirmation emailed!</span>
                    </div>
                    <h3 className="display" style={{ margin: '0 0 8px', fontSize: '30px' }}>
                      {createdResult.name}
                    </h3>
                    <p style={{ margin: '0 0 14px', fontSize: '14.5px', color: 'var(--ink-2)' }}>
                      Share the game code or live link with your group so they can join right away.
                      Your personal Access PIN is <strong>{createdResult.accessPin}</strong>.
                    </p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                      <button
                        type="button"
                        onClick={() => copyText(createdResult.code, 'create-code')}
                        className={`address-chip ${copiedItem === 'create-code' ? 'is-copied' : ''}`}
                        style={{ width: '100%', justifyContent: 'space-between' }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                          <span className="address-at">#</span>
                          <span className="address-text">Code: {createdResult.code}</span>
                        </span>
                        <span className="address-action">
                          {copiedItem === 'create-code' ? <Check size={12} /> : <Copy size={12} />}{' '}
                          {copiedItem === 'create-code' ? 'Copied Code' : 'Copy Code'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => copyText(createdResult.inviteUrl, 'create-link')}
                        className={`address-chip ${copiedItem === 'create-link' ? 'is-copied' : ''}`}
                        style={{ width: '100%', justifyContent: 'space-between' }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                          <span className="address-at">↗</span>
                          <span className="address-text">{createdResult.inviteUrl}</span>
                        </span>
                        <span className="address-action">
                          {copiedItem === 'create-link' ? <Check size={12} /> : <Copy size={12} />}{' '}
                          {copiedItem === 'create-link' ? 'Copied Link' : 'Copy Link'}
                        </span>
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={() => navigate(`/game/${createdResult.code}`)}
                        className="btn btn--red"
                      >
                        <span>Open Game Dashboard</span>
                        <span className="btn-icon">
                          <ArrowRight size={16} />
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => setCreatedResult(null)}
                      >
                        Create another
                      </button>
                    </div>
                  </div>
                ) : mode === 'join' ? (
                  <form onSubmit={handleJoinLookup} style={{ position: 'relative', zIndex: 2 }}>
                    <div className="ruled-row">
                      <span className="ruled-label">Code</span>
                      <input
                        className="ruled-input"
                        placeholder="e.g. KRIS-7X4M"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value)}
                        required
                      />
                    </div>
                    <p style={{ margin: '12px 0 18px', fontSize: '14px', color: 'var(--ink-soft)' }}>
                      Got an invitation code from your organizer? Enter it above to preview the
                      agreed gift budget, dates, and join the Secret Santa circle.
                    </p>
                    {error && <p className="error-text">{error}</p>}
                    <div className="composer-signoff">
                      see you inside,
                      <br />
                      kris kringle ✴
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                      <button type="submit" className="btn btn--red">
                        <span>find my group</span>
                        <span className="btn-icon">
                          <ArrowRight size={16} />
                        </span>
                      </button>
                      <Link to="/login" className="link-btn" style={{ fontSize: '13.5px', color: 'var(--ink-soft)' }}>
                        Already joined? Sign in
                      </Link>
                    </div>
                  </form>
                ) : !authUser && mode === 'create' ? (
                  <div style={{ position: 'relative', zIndex: 2, padding: '4px 0' }}>
                    <h3 className="display" style={{ margin: '0 0 6px', fontSize: '28px' }}>
                      Sign in to get started
                    </h3>
                    <p style={{ margin: '0 0 12px', fontSize: '13.5px', color: 'var(--ink-2)', lineHeight: 1.45 }}>
                      Register or sign in with your email ID and password so your name is shown and
                      your Secret Santa games stay saved.
                    </p>
                    <EmailPasswordAuthForm
                      defaultMode="register"
                      googleClientId={googleClientId}
                      googleConfigured={googleConfigured}
                      onSuccess={(u) => onAuthSuccess?.(u)}
                    />
                  </div>
                ) : (
                  <form onSubmit={handleCreate} style={{ position: 'relative', zIndex: 2 }}>
                    <div className="ruled-row">
                      <span className="ruled-label">Group</span>
                      <input
                        className="ruled-input is-hand"
                        placeholder="e.g. Kris Kringle Gift Exchange"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="ruled-row">
                      <span className="ruled-label">You</span>
                      <input
                        className="ruled-input"
                        placeholder="Your name"
                        value={creatorName}
                        onChange={(e) => setCreatorName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="ruled-row">
                      <span className="ruled-label">Mail</span>
                      <input
                        type="email"
                        className="ruled-input"
                        placeholder="your@email.com (for your assignment)"
                        value={creatorEmail}
                        onChange={(e) => setCreatorEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '74px 1fr 1fr',
                        gap: '8px',
                        alignItems: 'center',
                        minHeight: '36px',
                        padding: '4px 0',
                      }}
                    >
                      <select
                        className="ruled-input"
                        aria-label="Currency"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        style={{ fontWeight: 700 }}
                      >
                        <option value="$">$ USD</option>
                        <option value="₹">₹ INR</option>
                        <option value="€">€ EUR</option>
                        <option value="£">£ GBP</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        className="ruled-input"
                        placeholder="Min budget"
                        aria-label="Minimum gift budget"
                        value={budgetMin || ''}
                        onChange={(e) => setBudgetMin(e.target.value === '' ? 0 : Number(e.target.value))}
                      />
                      <input
                        type="number"
                        min={0}
                        className="ruled-input"
                        placeholder="Max budget"
                        aria-label="Maximum gift budget"
                        value={budgetMax || ''}
                        onChange={(e) => setBudgetMax(e.target.value === '' ? 0 : Number(e.target.value))}
                      />
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '10px',
                        minHeight: '36px',
                        padding: '4px 0',
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        <span>Start</span>
                        <input
                          type="date"
                          className="ruled-input"
                          style={{ fontSize: '13.5px' }}
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                        />
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        <span>Reveal</span>
                        <input
                          type="date"
                          className="ruled-input"
                          style={{ fontSize: '13.5px' }}
                          value={exchangeDate}
                          onChange={(e) => setExchangeDate(e.target.value)}
                        />
                      </label>
                    </div>

                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginTop: '10px',
                        fontSize: '13.5px',
                        color: 'var(--ink-2)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={creatorParticipates}
                        onChange={(e) => setCreatorParticipates(e.target.checked)}
                        style={{ accentColor: 'var(--red)', width: '16px', height: '16px' }}
                      />
                      <span>Include me as a Secret Santa player too</span>
                    </label>

                    {error && (
                      <p className="error-text" style={{ margin: '8px 0 0' }}>
                        {error}
                      </p>
                    )}

                    <div className="composer-signoff">
                      with love,
                      <br />
                      your secret santa ✴
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                      <button type="submit" className="btn btn--red" disabled={submitting}>
                        <Mail size={16} />
                        <span>{submitting ? 'creating game...' : 'create game, secretly'}</span>
                      </button>
                      <span style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                        Instant invite link &amp; game code
                      </span>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom scroll hint */}
        <div
          className="container"
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginTop: '30px',
            position: 'relative',
            zIndex: 10,
          }}
        >
          <a
            href="#how-it-works"
            style={{ fontSize: '13.5px', textDecoration: 'none', opacity: 0.88, fontWeight: 550 }}
          >
            Why not scroll more ↓
          </a>
        </div>
      </header>

      {/* SNOWBANK + MARQUEE TICKER */}
      <SnowbankDivider topColor="var(--red)" bottomColor="#131111" />
      <div className="ticker-bar" aria-hidden="true">
        <div className="ticker-track">
          <span>
            · kris kringle · secret santa · invite friends or colleagues · nobody draws themselves ·
            daily mystery tasks through email · always anonymous until reveal day ·
          </span>
          <span>
            · kris kringle · secret santa · invite friends or colleagues · nobody draws themselves ·
            daily mystery tasks through email · always anonymous until reveal day ·
          </span>
        </div>
      </div>

      {/* SECTION 2: Warm Cream Paper — "you organize, we deliver" */}
      <section id="how-it-works" className="ground-paper" style={{ padding: '78px 0 184px', position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            bottom: '-22px',
            right: 'clamp(12px, 5vw, 72px)',
            zIndex: 8,
            pointerEvents: 'none',
          }}
        >
          <JumpingSanta />
        </div>
        <div className="container">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
            <h2 className="display" style={{ margin: 0, fontSize: 'clamp(42px, 5vw, 66px)' }}>
              you organize, <span className="display-thin">santa delivers</span>
            </h2>
            <DeliveringSanta size={175} />
          </div>

          <div className="steps-grid">
            <article className="step-card">
              <div className="step-sticker">
                <StickerWriteLetter />
              </div>
              <div className="step-num">01</div>
              <h3 className="step-title display">
                you <span style={{ color: 'var(--red)' }}>create &amp; gift</span>
              </h3>
              <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: '15.5px' }}>
                Set your group name, gift budget range, start date, and exchange day. Share the
                unique link or code so everyone joins—organizer included.
              </p>
            </article>

            <article className="step-card">
              <div className="step-sticker">
                <StickerRunningElf />
              </div>
              <div className="step-num">02</div>
              <h3 className="step-title display">
                secret santa <span style={{ color: 'var(--red)' }}>assigns tasks</span>
              </h3>
              <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: '15.5px' }}>
                Every player is paired secretly with someone to gift and send daily tasks to—while
                the recipient never knows who their Secret Santa is.
              </p>
            </article>

            <article className="step-card">
              <div className="step-sticker">
                <StickerJoyfulReveal />
              </div>
              <div className="step-num">03</div>
              <h3 className="step-title display">
                gifts &amp; <span style={{ color: 'var(--red)' }}>grand reveal</span>
              </h3>
              <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: '15.5px' }}>
                On your gift exchange date, open your gifts, review every task and clue you received,
                guess your Secret Santa, and unseal every identity together.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* SECTION 3: Dark Ink Night Ground — "a mystery for you too." */}
      <SnowbankDivider topColor="#efe8da" bottomColor="#161312" />
      <section className="ground-ink" style={{ padding: '72px 0 88px', position: 'relative', overflow: 'hidden' }}>
        <div className="container" style={{ position: 'relative', textAlign: 'center' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '24px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: '0 0 auto', margin: '0 auto' }}>
              <SecretSantaShh size={215} />
            </div>

            <div style={{ flex: '1 1 420px', maxWidth: '580px', margin: '0 auto' }}>
              <h2 className="display" style={{ margin: '0 0 18px', fontSize: 'clamp(42px, 5vw, 68px)' }}>
                a mystery <span className="display-thin">for you too.</span>
              </h2>
              <p style={{ margin: '0 auto 30px', color: 'rgba(255,253,248,0.82)', fontSize: '17px', maxWidth: '46ch' }}>
                Your Mortal can complete your daily challenges and reply anonymously—while your own
                Secret Santa watches over you from the shadows until Gift Exchange Day.
              </p>
              <DotCountdown framed targetDate={exchangeDefault} />
            </div>

            <div style={{ flex: '0 0 auto', margin: '0 auto', position: 'relative' }}>
              <div
                style={{
                  position: 'absolute',
                  inset: '-24px',
                  background: 'radial-gradient(circle, rgba(201,4,25,0.35), transparent 70%)',
                  pointerEvents: 'none',
                }}
              />
              <WaxSeal size={92} className="float-slow" />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Crimson Paper Ground — "kind words only" + Animated Santa & Snowmen */}
      <SnowbankDivider topColor="#161312" bottomColor="#c90419" flip />
      <section className="ground-red" style={{ padding: '72px 0 156px', position: 'relative', overflow: 'hidden' }}>
        <HangingSnowflakes />

        <div className="container" style={{ position: 'relative', zIndex: 10 }}>
          <div className="rules-grid">
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: '10px' }}>
              <WavingSanta />
            </div>

            <div>
              <h2 className="display" style={{ margin: '0 0 22px', fontSize: 'clamp(42px, 5vw, 68px)' }}>
                kind words <span className="display-thin">only</span>
              </h2>

              <div style={{ display: 'grid', gap: '12px', fontSize: '17px', marginBottom: '30px' }}>
                <p style={{ margin: 0 }}>
                  <strong>Strict confidentiality.</strong>{' '}
                  <span style={{ opacity: 0.88 }}>
                    You only see who you are gifting—never who has you, not even as the organizer.
                  </span>
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Daily tasks, assigned anonymously.</strong>{' '}
                  <span style={{ opacity: 0.88 }}>
                    Your Secret Santa assigns fun challenges &amp; gift clues by email—without revealing who they are.
                  </span>
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Gentle task reminders.</strong>{' '}
                  <span style={{ opacity: 0.88 }}>
                    Nudge anyone who forgot today&rsquo;s task without ever spoiling a pairing.
                  </span>
                </p>
                <p style={{ margin: 0 }}>
                  <strong>Guess before the grand reveal.</strong>{' '}
                  <span style={{ opacity: 0.88 }}>
                    Review every clue you received and lock in your guess before identities unseal.
                  </span>
                </p>
              </div>

              <a href="#hero-composer" className="btn btn--paper">
                <span>start a kris kringle</span>
                <span className="btn-icon">
                  <ArrowRight size={17} />
                </span>
              </a>
            </div>
          </div>
        </div>

        {/* Festive Snowmen & Decorated Tree row along the bottom edge */}
        <div
          style={{
            position: 'absolute',
            bottom: '-10px',
            right: 'clamp(16px, 5vw, 64px)',
            display: 'flex',
            alignItems: 'flex-end',
            gap: '8px',
            zIndex: 7,
            pointerEvents: 'none',
          }}
        >
          <SnowmanBuddy size={74} variant={1} />
          <SnowmanBuddy size={84} variant={2} />
          <DecoratedTree size={156} />
          <SnowmanBuddy size={78} variant={3} />
        </div>
      </section>

      <SnowbankDivider topColor="#c90419" bottomColor="#161312" />
    </div>
  );
}
