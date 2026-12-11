import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  HelpCircle,
  Lock,
  Mail,
  Send,
  Settings,
  Shuffle,
  Sparkles,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { AuthUser, DashboardPayload } from '../types';
import { FairyLights } from '../components/FairyLights';
import { DotCountdown } from '../components/DotCountdown';
import { SnowbankDivider } from '../components/SnowbankDivider';
import { PineSprig, WaxSeal } from '../components/Stickers';
import { DecoratedTree, DeliveringSanta, JumpingSanta, SecretSantaShh } from '../components/SantaIllustrations';

interface DashboardPageProps {
  onEmailActivity: () => void;
  onOpenMailroom: (opts?: { gameCode?: string; email?: string }) => void;
  authUser?: AuthUser | null;
}

const CHALLENGE_PRESETS = [
  {
    title: 'Wear Festive Red Today',
    message: 'Sneak something crimson or festive into your outfit today without telling anyone why!',
    clue: 'Look for someone who loves spiced chai or hot cocoa.',
  },
  {
    title: 'Secret Compliment Mission',
    message: 'Give two colleagues or friends a genuine compliment today and brighten their day.',
    clue: 'My first or last name shares a letter with yours.',
  },
  {
    title: 'Holiday Song Drop',
    message: 'Hum or share your all-time favorite holiday song lyric in the group chat.',
    clue: 'I prefer winter mornings over summer afternoons.',
  },
  {
    title: 'Snack & Smile Break',
    message: 'Treat yourself to your favorite cozy snack or drink today—orders from your Secret Santa!',
    clue: 'This is clue #' + Math.floor(Math.random() * 4 + 1) + ' from your Secret Santa.',
  },
];

export function DashboardPage({ onEmailActivity, onOpenMailroom, authUser = null }: DashboardPageProps) {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tokenParam = searchParams.get('token');
  const prevAuthRef = useRef<AuthUser | null>(authUser);

  const cachedInitial = tokenParam ? null : api.getCachedDashboard(code);
  const [data, setData] = useState<DashboardPayload | null>(cachedInitial);
  const [loading, setLoading] = useState(!cachedInitial);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Tab state
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'mission' | 'mystery' | 'reveal' | 'organizer'>(
    initialTab === 'mystery' || initialTab === 'reveal' || initialTab === 'organizer'
      ? initialTab
      : 'mission'
  );

  // Inline Login form if unauthenticated
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Task composer
  const [taskTitle, setTaskTitle] = useState('');
  const [taskMessage, setTaskMessage] = useState('');
  const [taskClue, setTaskClue] = useState('');
  const [sendingTask, setSendingTask] = useState(false);

  // My wishlist hint edit
  const [myHintDraft, setMyHintDraft] = useState('');
  const [savingHint, setSavingHint] = useState(false);

  // Reply drafts per received task
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  // Guess state
  const [guessId, setGuessId] = useState<number | ''>('');
  const [giftOpened, setGiftOpened] = useState(false);

  // Organizer config edit
  const [cfgName, setCfgName] = useState('');
  const [cfgMin, setCfgMin] = useState(0);
  const [cfgMax, setCfgMax] = useState(0);
  const [cfgStart, setCfgStart] = useState('');
  const [cfgExchange, setCfgExchange] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadDashboard = async (overrideToken?: string | null, silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError('');
    try {
      const payload = await api.getDashboard(code, overrideToken);
      setData(payload);
      setAuthRequired(false);
      setMyHintDraft(payload.me?.giftHint || '');
      setGuessId(payload.me?.guessedSantaId ?? '');
      setGiftOpened(Boolean(payload.me?.giftOpened));
      setCfgName(payload.game.name);
      setCfgMin(payload.game.budgetMin);
      setCfgMax(payload.game.budgetMax);
      setCfgStart(payload.game.startDate);
      setCfgExchange(payload.game.exchangeDate);

      const requestedTab = searchParams.get('tab');
      if (overrideToken) {
        searchParams.delete('token');
        setSearchParams(searchParams, { replace: true });
      }
      if (
        requestedTab === 'mission' ||
        requestedTab === 'mystery' ||
        requestedTab === 'reveal' ||
        requestedTab === 'organizer'
      ) {
        setTab(requestedTab);
      } else if (!payload.me && payload.isOrganizer) {
        setTab('organizer');
      } else if (payload.game.status === 'revealed') {
        setTab('reveal');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load dashboard.';
      if (msg.toLowerCase().includes('sign in') || msg.toLowerCase().includes('unauthorized')) {
        setAuthRequired(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached = tokenParam ? null : api.getCachedDashboard(code);
    if (cached) {
      setData(cached);
      setAuthRequired(false);
      setLoading(false);
      void loadDashboard(null, true);
    } else {
      void loadDashboard(tokenParam, false);
    }
  }, [code]);

  useEffect(() => {
    if (prevAuthRef.current && !authUser) {
      setData(null);
      setAuthRequired(true);
    }
    prevAuthRef.current = authUser;
  }, [authUser]);

  const handleInlineLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setError('');
    try {
      await api.login({ gameCode: code, email: loginEmail, pin: loginPin });
      await loadDashboard(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const copyInvite = async () => {
    if (!data) return;
    await navigator.clipboard.writeText(data.inviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleAssignPairs = async () => {
    if (!data) return;
    setActionBusy(true);
    setError('');
    try {
      await api.assignPairs(data.game.code);
      showToast(`Secret Santas paired! Confidential emails sent.`);
      onEmailActivity();
      await loadDashboard(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign pairs.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSendingTask(true);
    setError('');
    try {
      const res = await api.sendTask(data.game.code, {
        title: taskTitle,
        message: taskMessage,
        clueHint: taskClue,
      });
      setTaskTitle('');
      setTaskMessage('');
      setTaskClue('');
      if (res.deliveryStatus === 'sent') {
        showToast(
          `Day ${res.dayNumber} task emailed directly to ${data.myGiftee?.name} (${res.gifteeEmail || data.myGiftee?.email})!`
        );
      } else if (res.deliveryStatus === 'failed') {
        showToast(
          `Task saved in dashboard, but email delivery failed (${res.deliveryError || 'check email settings'}).`
        );
      } else {
        showToast(
          `Day ${res.dayNumber} task delivered to ${data.myGiftee?.name}'s dashboard & Mailroom (configure Brevo/Resend/SMTP for real inbox emails).`
        );
      }
      onEmailActivity();
      await loadDashboard(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send task.');
    } finally {
      setSendingTask(false);
    }
  };

  const handleCompleteTask = async (taskId: number, completed: boolean) => {
    if (!data) return;
    try {
      await api.completeTask(data.game.code, taskId, {
        completed,
        reply: replyDrafts[taskId],
      });
      showToast(completed ? 'Challenge marked complete!' : 'Challenge status updated.');
      await loadDashboard(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task.');
    }
  };

  const handleSendReminders = async () => {
    if (!data) return;
    setActionBusy(true);
    try {
      const res = await api.sendReminders(data.game.code);
      showToast(
        res.remindedCount > 0
          ? `Sent task reminder emails to ${res.remindedCount} participant(s)!`
          : 'Everyone has already sent a task today!'
      );
      onEmailActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reminders.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenExchange = async () => {
    if (!data) return;
    setActionBusy(true);
    try {
      await api.openExchange(data.game.code);
      showToast('Final Gift Exchange & Guessing round is now open! Emails sent.');
      onEmailActivity();
      await loadDashboard(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open exchange.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReveal = async () => {
    if (!data) return;
    setActionBusy(true);
    try {
      await api.revealGame(data.game.code);
      showToast('Grand Reveal unlocked! All participants have been emailed.');
      onEmailActivity();
      await loadDashboard(null, true);
      setTab('reveal');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reveal game.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveGuess = async (e: FormEvent) => {
    e.preventDefault();
    if (!data || !guessId) return;
    setActionBusy(true);
    try {
      await api.submitGuess(data.game.code, {
        guessedSantaId: Number(guessId),
        giftOpened,
      });
      showToast('Your Secret Santa guess has been sealed!');
      await loadDashboard(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit guess.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setActionBusy(true);
    try {
      await api.updateConfig(data.game.code, {
        name: cfgName,
        budgetMin: cfgMin,
        budgetMax: cfgMax,
        startDate: cfgStart,
        exchangeDate: cfgExchange,
      });
      showToast('Game settings updated.');
      await loadDashboard(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveMyHint = async () => {
    if (!data) return;
    setSavingHint(true);
    try {
      await api.updateMe(data.game.code, { giftHint: myHintDraft });
      showToast('Updated your gift wishlist hints!');
      await loadDashboard(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save hint.');
    } finally {
      setSavingHint(false);
    }
  };

  if (loading) {
    return (
      <section className="ground-paper" style={{ padding: '140px 0', minHeight: '80vh' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <h1 className="display" style={{ fontSize: '36px' }}>
            Opening Secret Santa Dashboard...
          </h1>
        </div>
      </section>
    );
  }

  if (authRequired) {
    return (
      <div>
        <section className="ground-red" style={{ padding: '128px 0 92px', minHeight: '80vh', position: 'relative' }}>
          <FairyLights />
          <div className="container" style={{ maxWidth: '540px', position: 'relative', zIndex: 10 }}>
            <div className="composer is-flat">
              <WaxSeal className="composer-wax-seal" />
              <div className="composer-head">
                <span className="composer-stamp-title">CONFIDENTIAL ACCESS · {code.toUpperCase()}</span>
                <span className="composer-date">Sign In</span>
              </div>
              <h1 className="display" style={{ margin: '0 0 8px', fontSize: '32px' }}>
                Verify your seat in the circle
              </h1>
              <p style={{ margin: '0 0 16px', fontSize: '14.5px', color: 'var(--ink-soft)' }}>
                To keep Secret Santa pairings strictly confidential, enter your email and 6-character
                Access PIN (or open your personal link from the Mailroom).
              </p>

              <form onSubmit={handleInlineLogin} style={{ position: 'relative', zIndex: 2 }}>
                <div className="ruled-row">
                  <span className="ruled-label">Email</span>
                  <input
                    type="email"
                    className="ruled-input"
                    placeholder="you@example.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="ruled-row">
                  <span className="ruled-label">PIN</span>
                  <input
                    className="ruled-input"
                    placeholder="6-character PIN"
                    value={loginPin}
                    onChange={(e) => setLoginPin(e.target.value)}
                    required
                  />
                </div>
                {error && <p className="error-text">{error}</p>}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '18px' }}>
                  <button type="submit" className="btn btn--red" disabled={loginBusy}>
                    <span>{loginBusy ? 'checking...' : 'unlock dashboard'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => onOpenMailroom({ gameCode: code.toUpperCase() })}
                  >
                    <Mail size={15} />
                    <span>Open Mailroom</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
        <SnowbankDivider topColor="#c90419" bottomColor="#161312" />
      </div>
    );
  }

  if (!data) {
    return (
      <section className="ground-paper" style={{ padding: '140px 0', minHeight: '80vh' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <h1 className="display" style={{ fontSize: '36px' }}>
            {error || 'Game not found'}
          </h1>
          <Link to="/" className="btn btn--red">
            Go Home
          </Link>
        </div>
      </section>
    );
  }

  const { game, me, myGiftee, participants, sentTasks, receivedTasks, organizerStats, reveal } = data;

  const phaseIndex =
    game.status === 'registration'
      ? 0
      : game.status === 'assigned'
      ? 1
      : game.status === 'exchange'
      ? 2
      : 3;

  return (
    <div>
      {/* TOP CRIMSON HEADER STRIP */}
      <header className="ground-red" style={{ padding: '108px 0 46px', position: 'relative', overflow: 'hidden' }}>
        <FairyLights />
        <div style={{ position: 'absolute', bottom: '-12px', right: '14px', zIndex: 7, pointerEvents: 'none', opacity: 0.92 }}>
          <DecoratedTree size={108} />
        </div>
        <div className="container" style={{ position: 'relative', zIndex: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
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
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 13px',
                borderRadius: '999px',
                border: '1px solid rgba(255,253,248,0.2)',
                background: 'rgba(255,253,248,0.1)',
                color: '#fffdf8',
                fontSize: '12.5px',
                fontWeight: 600,
              }}
            >
              <span>Home</span>
            </Link>
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: '24px',
            }}
          >
            <div>
              <div className="eyebrow" style={{ opacity: 0.88, marginBottom: '6px' }}>
                {me ? `SIGNED IN AS ${me.name.toUpperCase()}` : `ORGANIZER CONSOLE`} · {game.code}
              </div>
              <h1 className="display" style={{ margin: '0 0 12px', fontSize: 'clamp(36px, 4.4vw, 60px)' }}>
                {game.name}
              </h1>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={copyInvite}
                  className={`address-chip ${copiedInvite ? 'is-copied' : ''}`}
                >
                  <span className="address-at">#</span>
                  <span className="address-text">
                    {game.code} · Invite Link
                  </span>
                  <span className="address-action">
                    {copiedInvite ? <Check size={12} /> : <Copy size={12} />}{' '}
                    {copiedInvite ? 'Copied' : 'Copy'}
                  </span>
                </button>

                <span
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    background: 'rgba(19,17,17,0.24)',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  <Gift size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} />
                  Budget: {game.currency}{game.budgetMin} – {game.currency}{game.budgetMax}
                </span>

                <span
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    background: 'rgba(19,17,17,0.24)',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  <Calendar size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} />
                  Exchange: {game.exchangeDate}
                </span>
              </div>
            </div>

            <DotCountdown
              framed
              size={2.7}
              targetDate={game.exchangeDate}
              label={
                game.status === 'revealed'
                  ? 'Grand Reveal Completed!'
                  : `Countdown to Gift Exchange (${game.exchangeDate})`
              }
            />
          </div>

          {/* 4-Stage Phase Stepper */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '8px',
              marginTop: '28px',
            }}
          >
            {[
              '1. Registration',
              '2. Secret Pairings & Tasks',
              '3. Gift Exchange & Guessing',
              '4. Grand Reveal',
            ].map((label, idx) => {
              const active = idx === phaseIndex;
              const done = idx < phaseIndex;
              return (
                <div
                  key={label}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '12px',
                    fontSize: '12.5px',
                    fontWeight: active ? 750 : 550,
                    background: active
                      ? 'var(--white)'
                      : done
                      ? 'rgba(255,253,248,0.24)'
                      : 'rgba(19,17,17,0.22)',
                    color: active ? 'var(--ink)' : 'var(--white)',
                    border: active ? '0' : '1px solid rgba(255,253,248,0.16)',
                  }}
                >
                  {done ? '✓ ' : ''}
                  {label}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      <SnowbankDivider topColor="#c90419" bottomColor="#efe8da" />

      {/* MAIN DASHBOARD WORKSPACE ON CREAM PAPER */}
      <main className="ground-paper" style={{ padding: '26px 0 88px', minHeight: '62vh' }}>
        <div className="container">
          {toast && (
            <div
              className="paper-card"
              style={{
                marginBottom: '18px',
                borderLeft: '5px solid #0e5930',
                padding: '14px 18px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontWeight: 650,
              }}
            >
              <CheckCircle2 size={18} color="#0e5930" />
              <span>{toast}</span>
            </div>
          )}

          {error && (
            <div
              className="paper-card"
              style={{
                marginBottom: '18px',
                borderLeft: '5px solid var(--red)',
                padding: '14px 18px',
                color: 'var(--red-deep)',
                fontWeight: 650,
              }}
            >
              {error}
            </div>
          )}

          {/* Navigation Tabs */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '26px',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {me && tab !== 'mission' && (
                <button
                  type="button"
                  onClick={() => setTab('mission')}
                  className="btn btn--small btn--ghost"
                  title="Return to main Secret Santa dashboard"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Dashboard</span>
                </button>
              )}
              {me && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('mission')}
                    className={`btn btn--small ${tab === 'mission' ? 'btn--red' : 'btn--paper'}`}
                  >
                    <Send size={14} />
                    <span>My Mission &amp; Daily Tasks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('mystery')}
                    className={`btn btn--small ${tab === 'mystery' ? 'btn--red' : 'btn--paper'}`}
                  >
                    <Sparkles size={14} />
                    <span>Received Tasks ({receivedTasks.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('reveal')}
                    className={`btn btn--small ${tab === 'reveal' ? 'btn--red' : 'btn--paper'}`}
                  >
                    <Gift size={14} />
                    <span>Exchange &amp; Reveal</span>
                  </button>
                </>
              )}
              {data.isOrganizer && (
                <button
                  type="button"
                  onClick={() => setTab('organizer')}
                  className={`btn btn--small ${tab === 'organizer' ? 'btn--ink' : 'btn--paper'}`}
                >
                  <Settings size={14} />
                  <span>Organizer Controls</span>
                </button>
              )}
            </div>

            {me && (
              <button
                type="button"
                className="btn btn--small btn--ghost"
                onClick={() => onOpenMailroom({ gameCode: game.code, email: me.email })}
              >
                <Mail size={14} />
                <span>My Inbox ({me.email})</span>
              </button>
            )}
          </div>

          {/* TAB 1: MY MISSION (ASSIGNED MORTAL + DAILY TASK COMPOSER) */}
          {tab === 'mission' && me && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '28px',
                alignItems: 'start',
              }}
            >
              {/* Left Column: Assigned Mortal Dossier + My Wishlist */}
              <div style={{ display: 'grid', gap: '20px' }}>
                <div className="paper-card" style={{ position: 'relative' }}>
                  <div className="eyebrow" style={{ color: 'var(--red)', marginBottom: '6px' }}>
                    CONFIDENTIAL PAIRING
                  </div>

                  {game.status === 'registration' ? (
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <SecretSantaShh size={115} />
                      <div style={{ flex: '1 1 200px' }}>
                        <h2 className="display" style={{ margin: '0 0 10px', fontSize: '30px' }}>
                          Waiting for Secret Draw
                        </h2>
                        <p style={{ color: 'var(--ink-soft)', margin: '0 0 14px' }}>
                          <strong>{participants.length}</strong> player(s) have joined{' '}
                          <strong>{game.name}</strong> so far. Once everyone is in,{' '}
                          <strong>{game.organizerName}</strong> will click &ldquo;Assign Someone&rdquo;
                          and your confidential Mortal will appear right here (and in your email!).
                        </p>
                        {data.isOrganizer && (
                          <button
                            type="button"
                            onClick={handleAssignPairs}
                            className="btn btn--red"
                            disabled={actionBusy || participants.length < 2}
                          >
                            <Shuffle size={16} />
                            <span>
                              {participants.length < 2
                                ? 'Need at least 2 players'
                                : actionBusy
                                ? 'Drawing pairs...'
                                : 'Assign Someone Now'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : myGiftee ? (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                        <div>
                          <h2 className="display" style={{ margin: '0 0 4px', fontSize: '34px' }}>
                            You are gifting{' '}
                            <span style={{ color: 'var(--red)' }}>{myGiftee.name}</span>
                          </h2>
                          <div style={{ fontSize: '13.5px', color: 'var(--ink-soft)', marginBottom: '14px' }}>
                            {myGiftee.email} · Only you can see this assignment.
                          </div>
                        </div>
                        <SecretSantaShh size={92} />
                      </div>

                      <div
                        style={{
                          padding: '14px 16px',
                          borderRadius: '14px',
                          background: 'var(--paper)',
                          border: '1px dashed var(--paper-3)',
                          marginBottom: '16px',
                        }}
                      >
                        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--ink-soft)' }}>
                          THEIR GIFT HINTS / WISHLIST
                        </div>
                        <div style={{ fontSize: '15px', marginTop: '4px' }}>
                          {myGiftee.giftHint
                            ? myGiftee.giftHint
                            : 'No hints added yet—send them a fun daily task to learn what they like!'}
                        </div>
                      </div>

                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '14px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={me.giftReady}
                          onChange={async (e) => {
                            await api.updateMe(game.code, { giftReady: e.target.checked });
                            await loadDashboard(null, true);
                          }}
                          style={{ accentColor: 'var(--red)', width: '17px', height: '17px' }}
                        />
                        <span>
                          I&rsquo;ve prepared {myGiftee.name}&rsquo;s gift ({game.currency}
                          {game.budgetMin}–{game.currency}
                          {game.budgetMax})
                        </span>
                      </label>
                    </div>
                  ) : null}
                </div>

                {/* My Own Wishlist Hint Card */}
                <div className="paper-card">
                  <h3 className="display" style={{ margin: '0 0 8px', fontSize: '22px' }}>
                    Your Gift Hints (for your Secret Santa)
                  </h3>
                  <p style={{ margin: '0 0 12px', fontSize: '13.5px', color: 'var(--ink-soft)' }}>
                    Your unknown Angel can see these hints anonymously. Access PIN:{' '}
                    <strong>{me.accessPin}</strong>
                  </p>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      className="input"
                      placeholder="Favorite coffee, books, hobbies, sizes..."
                      value={myHintDraft}
                      onChange={(e) => setMyHintDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn--ink btn--small"
                      onClick={handleSaveMyHint}
                      disabled={savingHint}
                    >
                      {savingHint ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>

                {/* History of tasks I sent */}
                {sentTasks.length > 0 && (
                  <div className="paper-card">
                    <h3 className="display" style={{ margin: '0 0 14px', fontSize: '24px' }}>
                      Tasks Sent to {myGiftee?.name}
                    </h3>
                    <div style={{ display: 'grid', gap: '12px' }}>
                      {sentTasks.map((t) => (
                        <div
                          key={t.id}
                          style={{
                            padding: '14px',
                            borderRadius: '14px',
                            background: 'var(--paper)',
                            border: '1px solid var(--paper-3)',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                            <strong>
                              Day {t.day_number}: {t.title}
                            </strong>
                            <span
                              className={`pill-badge ${
                                t.completed ? 'pill-badge--green' : 'pill-badge--ink'
                              }`}
                            >
                              {t.completed ? 'Completed ✓' : 'Emailed'}
                            </span>
                          </div>
                          <p style={{ margin: '6px 0 0', fontSize: '14px', color: 'var(--ink-2)' }}>
                            {t.message}
                          </p>
                          {t.giftee_reply && (
                            <div
                              style={{
                                marginTop: '8px',
                                padding: '8px 12px',
                                borderRadius: '10px',
                                background: 'var(--white)',
                                fontSize: '13.5px',
                                borderLeft: '3px solid var(--red)',
                              }}
                            >
                              <strong>{myGiftee?.name} replied:</strong> &ldquo;{t.giftee_reply}&rdquo;
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: North Pole Post Anonymous Daily Task Composer */}
              <div>
                <div className="composer">
                  <WaxSeal className="composer-wax-seal" />
                  <PineSprig className="composer-pine-sprig" />

                  <div className="composer-head">
                    <span className="composer-stamp-title">SECRET SANTA · DAILY TASK</span>
                    <span className="composer-date">Day {sentTasks.length + 1}</span>
                  </div>

                  {game.status === 'registration' ? (
                    <div style={{ position: 'relative', zIndex: 2, padding: '16px 0' }}>
                      <Lock size={24} color="var(--red)" style={{ marginBottom: '8px' }} />
                      <h3 className="display" style={{ margin: '0 0 8px', fontSize: '26px' }}>
                        Task delivery unlocks after pairing
                      </h3>
                      <p style={{ margin: 0, fontSize: '14.5px', color: 'var(--ink-soft)' }}>
                        Once {game.organizerName} runs Secret Santa assignments, you can write fun
                        challenges &amp; clues here and we&rsquo;ll email them secretly!
                      </p>
                    </div>
                  ) : game.status === 'revealed' ? (
                    <div style={{ position: 'relative', zIndex: 2, padding: '16px 0' }}>
                      <h3 className="display" style={{ margin: '0 0 8px', fontSize: '26px' }}>
                        Identities have been revealed!
                      </h3>
                      <p style={{ margin: 0, fontSize: '14.5px', color: 'var(--ink-soft)' }}>
                        Check the Exchange &amp; Reveal tab to see everyone&rsquo;s pairings and guesses.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleSendTask} style={{ position: 'relative', zIndex: 2 }}>
                      <div className="ruled-row">
                        <span className="ruled-label">To</span>
                        <span style={{ fontWeight: 700, fontSize: '16px' }}>
                          {myGiftee?.name}{' '}
                          <span style={{ color: 'var(--ink-soft)', fontWeight: 400 }}>
                            ({myGiftee?.email} · sent anonymously)
                          </span>
                        </span>
                      </div>

                      {/* Quick challenge chips */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '10px 0 12px' }}>
                        {CHALLENGE_PRESETS.map((preset) => (
                          <button
                            key={preset.title}
                            type="button"
                            onClick={() => {
                              setTaskTitle(preset.title);
                              setTaskMessage(preset.message);
                              setTaskClue(preset.clue);
                            }}
                            style={{
                              border: '1px solid var(--paper-3)',
                              background: 'var(--white)',
                              borderRadius: '999px',
                              padding: '4px 10px',
                              fontSize: '12px',
                              fontWeight: 600,
                            }}
                          >
                            + {preset.title}
                          </button>
                        ))}
                      </div>

                      <div className="ruled-row">
                        <span className="ruled-label">Task</span>
                        <input
                          className="ruled-input"
                          placeholder="Challenge title (e.g. Wear festive red tomorrow)"
                          value={taskTitle}
                          onChange={(e) => setTaskTitle(e.target.value)}
                          required
                        />
                      </div>

                      <textarea
                        className="ruled-textarea"
                        placeholder="Write your personalized message or riddle here..."
                        value={taskMessage}
                        onChange={(e) => setTaskMessage(e.target.value)}
                        required
                      />

                      <div className="ruled-row">
                        <span className="ruled-label">Clue</span>
                        <input
                          className="ruled-input"
                          placeholder="Optional hint about who you are..."
                          value={taskClue}
                          onChange={(e) => setTaskClue(e.target.value)}
                        />
                      </div>

                      <div className="composer-signoff">
                        with love,
                        <br />
                        your secret santa ✴
                      </div>

                      <button type="submit" className="btn btn--red" disabled={sendingTask}>
                        <Mail size={16} />
                        <span>{sendingTask ? 'delivering...' : 'send task, secretly'}</span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MY MYSTERY (RECEIVED TASKS FROM MY SECRET SANTA) */}
          {tab === 'mystery' && me && (
            <div style={{ maxWidth: '780px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', marginBottom: '20px', flexWrap: 'wrap' }}>
                <div>
                  <h2 className="display" style={{ margin: '0 0 6px', fontSize: '34px' }}>
                    Received Tasks <span className="display-thin">&amp; Secret Clues</span>
                  </h2>
                  <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                    Everything below was sent anonymously by your Secret Santa. Complete tasks and
                    leave them a note!
                  </p>
                </div>
                <DeliveringSanta size={115} />
              </div>

              {receivedTasks.length === 0 ? (
                <div className="paper-card" style={{ textAlign: 'center', padding: '42px 24px' }}>
                  <Sparkles size={30} color="var(--red)" style={{ margin: '0 auto 10px' }} />
                  <h3 className="display" style={{ margin: '0 0 8px', fontSize: '26px' }}>
                    No mystery tasks in your stocking yet
                  </h3>
                  <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                    Your Secret Santa hasn&rsquo;t sent a challenge yet—when they do, it will arrive
                    in your email and appear right here.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '18px' }}>
                  {receivedTasks.map((t) => (
                    <article key={t.id} className="paper-card">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          marginBottom: '8px',
                        }}
                      >
                        <span className="pill-badge pill-badge--red">
                          Day {t.dayNumber} · From {t.senderName || 'Your Secret Santa ✴'}
                        </span>
                        <span className={`pill-badge ${t.completed ? 'pill-badge--green' : 'pill-badge--ink'}`}>
                          {t.completed ? 'Completed ✓' : 'Pending'}
                        </span>
                      </div>

                      <h3 className="display" style={{ margin: '0 0 8px', fontSize: '26px' }}>
                        {t.title}
                      </h3>
                      <p style={{ margin: '0 0 10px', fontSize: '16px', color: 'var(--ink-2)' }}>
                        {t.message}
                      </p>
                      {t.clueHint && (
                        <div
                          style={{
                            padding: '10px 14px',
                            borderRadius: '12px',
                            background: 'var(--paper)',
                            fontSize: '14px',
                            marginBottom: '12px',
                          }}
                        >
                          <strong>Mystery Clue:</strong> {t.clueHint}
                        </div>
                      )}

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                        <input
                          className="input"
                          style={{ flex: '1 1 220px', minHeight: '40px' }}
                          placeholder={t.gifteeReply || 'Write an anonymous reply to your Secret Santa...'}
                          value={replyDrafts[t.id] ?? t.gifteeReply ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className={`btn btn--small ${t.completed ? 'btn--ink' : 'btn--red'}`}
                          onClick={() => handleCompleteTask(t.id, true)}
                        >
                          <Check size={14} />
                          <span>{t.completed ? 'Update Reply' : 'Mark Done & Reply'}</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: GIFT EXCHANGE & IDENTITY REVEAL */}
          {tab === 'reveal' && me && (
            <div style={{ maxWidth: '880px', display: 'grid', gap: '22px' }}>
              {game.status === 'revealed' && reveal ? (
                <>
                  <div
                    className="ground-red"
                    style={{ borderRadius: '22px', padding: '32px 28px', textAlign: 'center' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
                      <JumpingSanta size={145} />
                    </div>
                    <div className="eyebrow" style={{ opacity: 0.85, marginBottom: '6px' }}>
                      THE WRAPPING IS OFF · GRAND REVEAL
                    </div>
                    <h2 className="display" style={{ margin: '0 0 10px', fontSize: 'clamp(36px, 4.5vw, 56px)' }}>
                      Your Secret Santa was{' '}
                      <span style={{ textDecoration: 'underline', textUnderlineOffset: '6px' }}>
                        {reveal.mySanta?.name || 'revealed'}
                      </span>
                      !
                    </h2>
                    {reveal.guessedCorrectly !== null && (
                      <p style={{ margin: '0 auto', fontSize: '17px', opacity: 0.92 }}>
                        {reveal.guessedCorrectly
                          ? 'Spot on! You guessed your Secret Santa correctly!'
                          : 'Plot twist! Your guess didn’t match—what a sneaky Secret Santa!'}
                      </p>
                    )}
                  </div>

                  <div className="paper-card">
                    <h3 className="display" style={{ margin: '0 0 16px', fontSize: '28px' }}>
                      Complete Group Pairing Ring
                    </h3>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {reveal.pairings.map((pair) => (
                        <div
                          key={pair.santaId}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '12px 16px',
                            borderRadius: '14px',
                            background: 'var(--paper)',
                          }}
                        >
                          <div style={{ fontSize: '15.5px' }}>
                            <strong>{pair.santaName}</strong> → gifted →{' '}
                            <strong>{pair.gifteeName}</strong>
                          </div>
                          <div style={{ fontSize: '13px' }}>
                            {pair.gifteeGuessedName ? (
                              <span
                                className={`pill-badge ${
                                  pair.correctGuess ? 'pill-badge--green' : 'pill-badge--ink'
                                }`}
                              >
                                {pair.gifteeName} guessed {pair.gifteeGuessedName}{' '}
                                {pair.correctGuess ? '✓' : '✗'}
                              </span>
                            ) : (
                              <span className="pill-badge pill-badge--ink">No guess submitted</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="paper-card">
                  <div className="eyebrow" style={{ color: 'var(--red)', marginBottom: '6px' }}>
                    FINAL GIFT EXCHANGE &amp; GUESSING ROUND
                  </div>
                  <h2 className="display" style={{ margin: '0 0 10px', fontSize: '32px' }}>
                    Who is your Secret Santa?
                  </h2>
                  <p style={{ color: 'var(--ink-soft)', margin: '0 0 18px' }}>
                    {game.status === 'registration'
                      ? 'Assignments have not been drawn yet.'
                      : game.status === 'assigned'
                      ? `Gift Exchange opens on ${game.exchangeDate} (or when your organizer opens the exchange round). You can already review your clues and lock in an early guess!`
                      : 'Gift Exchange is live! Open your gift, review the clues you received, and submit your final guess before the Grand Reveal.'}
                  </p>

                  {receivedTasks.length > 0 && (
                    <div
                      style={{
                        padding: '16px',
                        borderRadius: '14px',
                        background: 'var(--paper)',
                        marginBottom: '20px',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '8px' }}>
                        CLUES YOU RECEIVED ({receivedTasks.length})
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px' }}>
                        {receivedTasks.map((t) => (
                          <li key={t.id} style={{ fontSize: '14.5px' }}>
                            <strong>Day {t.dayNumber} ({t.title}):</strong> {t.clueHint || t.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {game.status !== 'registration' && (
                    <form onSubmit={handleSaveGuess} style={{ display: 'grid', gap: '14px', maxWidth: '460px' }}>
                      <div className="field">
                        <label htmlFor="guess-select">I think my Secret Santa is...</label>
                        <select
                          id="guess-select"
                          className="input"
                          value={guessId}
                          onChange={(e) => setGuessId(e.target.value ? Number(e.target.value) : '')}
                          required
                        >
                          <option value="">Choose a player...</option>
                          {participants
                            .filter((p) => p.id !== me.id)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                        </select>
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14.5px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={giftOpened}
                          onChange={(e) => setGiftOpened(e.target.checked)}
                          style={{ accentColor: 'var(--red)', width: '17px', height: '17px' }}
                        />
                        <span>I&rsquo;ve opened / received my exchange gift!</span>
                      </label>

                      <button type="submit" className="btn btn--red" disabled={actionBusy}>
                        <HelpCircle size={16} />
                        <span>{me.guessedSantaId ? 'Update My Guess' : 'Lock In My Guess'}</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: ORGANIZER CONTROLS */}
          {tab === 'organizer' && data.isOrganizer && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '24px',
                alignItems: 'start',
              }}
            >
              {/* Left: Phase Controls & Roster */}
              <div style={{ display: 'grid', gap: '20px' }}>
                <div className="paper-card">
                  <div className="eyebrow" style={{ color: 'var(--red)', marginBottom: '6px' }}>
                    ORGANIZER ACTION CENTER
                  </div>
                  <h2 className="display" style={{ margin: '0 0 10px', fontSize: '30px' }}>
                    Game Milestones
                  </h2>
                  <p style={{ margin: '0 0 16px', fontSize: '14.5px', color: 'var(--ink-soft)' }}>
                    Note: To preserve true anonymity, even as the organizer you cannot view other
                    players&rsquo; secret pairings until the Grand Reveal.
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    {game.status === 'registration' && (
                      <button
                        type="button"
                        onClick={handleAssignPairs}
                        className="btn btn--red"
                        disabled={actionBusy || participants.length < 2}
                      >
                        <Shuffle size={16} />
                        <span>
                          {actionBusy ? 'Assigning...' : 'Assign Someone (Draw Secret Santas)'}
                        </span>
                      </button>
                    )}

                    {(game.status === 'assigned' || game.status === 'exchange') && (
                      <button
                        type="button"
                        onClick={handleSendReminders}
                        className="btn btn--ink"
                        disabled={actionBusy}
                      >
                        <Bell size={16} />
                        <span>Send Daily Task Reminders</span>
                      </button>
                    )}

                    {game.status === 'assigned' && (
                      <button
                        type="button"
                        onClick={handleOpenExchange}
                        className="btn btn--red"
                        disabled={actionBusy}
                      >
                        <Gift size={16} />
                        <span>Open Gift Exchange &amp; Guessing</span>
                      </button>
                    )}

                    {(game.status === 'assigned' || game.status === 'exchange') && (
                      <button
                        type="button"
                        onClick={handleReveal}
                        className="btn btn--ghost"
                        disabled={actionBusy}
                      >
                        <Unlock size={16} />
                        <span>Reveal All Identities</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Participant Roster */}
                <div className="paper-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <h3 className="display" style={{ margin: 0, fontSize: '24px' }}>
                      <Users size={18} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '6px' }} />
                      Participants ({organizerStats?.length || participants.length})
                    </h3>
                  </div>

                  <div style={{ display: 'grid', gap: '8px' }}>
                    {organizerStats?.map((p) => (
                      <div
                        key={p.id}
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '12px 14px',
                          borderRadius: '12px',
                          background: 'var(--paper)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '15px' }}>
                            {p.name} {p.isOrganizer ? '★' : ''}
                          </div>
                          <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                            {p.email}
                            {p.accessPin ? ` · PIN: ${p.accessPin}` : ''}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {game.status !== 'registration' && (
                            <>
                              <span
                                className={`pill-badge ${
                                  p.hasTaskToday ? 'pill-badge--green' : 'pill-badge--gold'
                                }`}
                              >
                                {p.hasTaskToday ? 'Task today ✓' : `${p.tasksSentCount} tasks`}
                              </span>
                              {game.status !== 'assigned' && (
                                <span
                                  className={`pill-badge ${
                                    p.hasGuessed ? 'pill-badge--green' : 'pill-badge--ink'
                                  }`}
                                >
                                  {p.hasGuessed ? 'Guessed ✓' : 'No guess'}
                                </span>
                              )}
                            </>
                          )}
                          {game.status === 'registration' && !p.isOrganizer && (
                            <button
                              type="button"
                              className="btn btn--small btn--ghost"
                              title="Remove participant"
                              onClick={async () => {
                                await api.removeParticipant(game.code, p.id);
                                await loadDashboard(null, true);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Game Settings */}
              <div className="paper-card">
                <h3 className="display" style={{ margin: '0 0 14px', fontSize: '26px' }}>
                  Game Configuration
                </h3>
                <form onSubmit={handleSaveConfig} style={{ display: 'grid', gap: '14px' }}>
                  <div className="field">
                    <label>Group Name</label>
                    <input className="input" value={cfgName} onChange={(e) => setCfgName(e.target.value)} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div className="field">
                      <label>Min Budget ({game.currency})</label>
                      <input
                        type="number"
                        className="input"
                        value={cfgMin}
                        onChange={(e) => setCfgMin(Number(e.target.value))}
                      />
                    </div>
                    <div className="field">
                      <label>Max Budget ({game.currency})</label>
                      <input
                        type="number"
                        className="input"
                        value={cfgMax}
                        onChange={(e) => setCfgMax(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div className="field">
                      <label>Start Date</label>
                      <input
                        type="date"
                        className="input"
                        value={cfgStart}
                        onChange={(e) => setCfgStart(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label>Final Gift Exchange Date</label>
                      <input
                        type="date"
                        className="input"
                        value={cfgExchange}
                        onChange={(e) => setCfgExchange(e.target.value)}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn--ink" disabled={actionBusy}>
                    Save Configuration
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </main>

      <SnowbankDivider topColor="#efe8da" bottomColor="#161312" />
    </div>
  );
}
