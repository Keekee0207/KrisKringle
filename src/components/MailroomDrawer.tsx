import { useEffect, useState } from 'react';
import { X, Mail, Eye, EyeOff, RefreshCw, ExternalLink, CheckCircle2, Sparkles } from 'lucide-react';
import { api } from '../api';
import { EmailItem } from '../types';

interface MailroomDrawerProps {
  open: boolean;
  onClose: () => void;
  defaultGameCode?: string;
  defaultEmail?: string;
}

const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  JOIN_CONFIRMATION: { label: 'Join Confirmation', color: 'pill-badge--ink' },
  ASSIGNMENT_READY: { label: 'Secret Assignment', color: 'pill-badge--red' },
  DAILY_TASK: { label: 'Anonymous Daily Task', color: 'pill-badge--red' },
  TASK_REMINDER: { label: 'Task Reminder', color: 'pill-badge--gold' },
  EXCHANGE_PHASE_OPEN: { label: 'Gift Exchange Open', color: 'pill-badge--gold' },
  IDENTITY_REVEAL: { label: 'Grand Reveal', color: 'pill-badge--green' },
  LOGIN_PIN: { label: 'Sign-In Link', color: 'pill-badge--ink' },
};

export function MailroomDrawer({ open, onClose, defaultGameCode = '', defaultEmail = '' }: MailroomDrawerProps) {
  const [emails, setEmails] = useState<EmailItem[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [emailTransport, setEmailTransport] = useState<'brevo' | 'resend' | 'smtp' | 'none'>('none');
  const [loading, setLoading] = useState(false);
  const [emailFilter, setEmailFilter] = useState(defaultEmail);
  const [codeFilter, setCodeFilter] = useState(defaultGameCode);
  const [selected, setSelected] = useState<EmailItem | null>(null);
  const [unsealedIds, setUnsealedIds] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (defaultGameCode) setCodeFilter(defaultGameCode);
    if (defaultEmail) setEmailFilter(defaultEmail);
  }, [defaultGameCode, defaultEmail]);

  const loadEmails = async () => {
    setLoading(true);
    try {
      const res = await api.getEmails({
        email: emailFilter.trim() || undefined,
        gameCode: codeFilter.trim() || undefined,
      });
      setEmails(res.emails);
      setSmtpConfigured(res.smtpConfigured);
      setEmailTransport(res.emailTransport || (res.smtpConfigured ? 'smtp' : 'none'));
      if (res.emails.length > 0) {
        setSelected((prev) =>
          prev ? res.emails.find((e) => e.id === prev.id) || res.emails[0] : res.emails[0]
        );
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadEmails();
    }
  }, [open]);

  if (!open) return null;

  const isSensitive = (email: EmailItem) =>
    email.emailType === 'ASSIGNMENT_READY' || email.emailType === 'IDENTITY_REVEAL';

  const isRevealed = (email: EmailItem) => !isSensitive(email) || Boolean(unsealedIds[email.id]);

  const handleSelect = (email: EmailItem) => {
    setSelected(email);
    if (!email.isRead) {
      void api.markEmailRead(email.id);
      setEmails((prev) => prev.map((e) => (e.id === email.id ? { ...e, isRead: true } : e)));
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 900,
        background: 'rgba(19, 17, 17, 0.7)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(920px, 100vw)',
          height: '100%',
          background: 'var(--ground-paper)',
          color: 'var(--ink)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-24px 0 60px rgba(0, 0, 0, 0.45)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 26px',
            borderBottom: '1px solid var(--paper-3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            background: 'var(--white)',
          }}
        >
          <div>
            <div className="eyebrow" style={{ color: 'var(--red)', marginBottom: '2px' }}>
              KRIS KRINGLE MAILROOM
            </div>
            <h2 className="display" style={{ margin: 0, fontSize: '26px' }}>
              Email Outbox <span className="display-thin">&amp; Notifications</span>
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span className={`pill-badge ${smtpConfigured ? 'pill-badge--green' : 'pill-badge--gold'}`}>
              {emailTransport === 'brevo'
                ? 'Brevo HTTPS Active'
                : emailTransport === 'resend'
                  ? 'Resend HTTPS Active'
                  : emailTransport === 'smtp'
                    ? 'SMTP Configured'
                    : 'Built-in Mailroom Preview'}
            </span>
            <button
              type="button"
              onClick={loadEmails}
              className="btn btn--small btn--ghost"
              title="Refresh emails"
            >
              <RefreshCw size={14} />
              refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn--small btn--ink"
              aria-label="Close mailroom"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div
          style={{
            padding: '12px 26px',
            borderBottom: '1px solid var(--paper-3)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            alignItems: 'center',
            background: 'var(--paper)',
          }}
        >
          <input
            className="input"
            style={{ maxWidth: '240px', minHeight: '38px', padding: '6px 12px', fontSize: '14px' }}
            placeholder="Filter by recipient email..."
            value={emailFilter}
            onChange={(e) => setEmailFilter(e.target.value)}
          />
          <input
            className="input"
            style={{ maxWidth: '150px', minHeight: '38px', padding: '6px 12px', fontSize: '14px' }}
            placeholder="Game code (KRIS-...)"
            value={codeFilter}
            onChange={(e) => setCodeFilter(e.target.value)}
          />
          <button type="button" onClick={loadEmails} className="btn btn--small btn--red">
            Filter
          </button>
          {(emailFilter || codeFilter) && (
            <button
              type="button"
              className="link-btn"
              style={{ fontSize: '13px' }}
              onClick={() => {
                setEmailFilter('');
                setCodeFilter('');
                setTimeout(() => void loadEmails(), 10);
              }}
            >
              show all
            </button>
          )}
        </div>

        {/* Body split */}
        <div
          style={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: 'minmax(260px, 340px) 1fr',
            minHeight: 0,
          }}
        >
          {/* List */}
          <div
            style={{
              borderRight: '1px solid var(--paper-3)',
              overflowY: 'auto',
              padding: '12px',
              display: 'grid',
              gap: '8px',
              alignContent: 'start',
            }}
          >
            {loading && <p style={{ padding: '12px', color: 'var(--ink-soft)' }}>Checking sleigh bags...</p>}
            {!loading && emails.length === 0 && (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                <Mail size={28} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                <p style={{ margin: 0, fontSize: '14px' }}>
                  No emails yet. Create a game, join a group, or send a daily task to watch emails arrive here!
                </p>
              </div>
            )}
            {emails.map((item) => {
              const badge = TYPE_LABELS[item.emailType] || {
                label: item.emailType,
                color: 'pill-badge--ink',
              };
              const isActive = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item)}
                  style={{
                    textAlign: 'left',
                    border: isActive ? '1.5px solid var(--ink)' : '1px solid var(--paper-3)',
                    background: isActive ? 'var(--white)' : 'rgba(255,253,248,0.6)',
                    borderRadius: '14px',
                    padding: '12px 14px',
                    boxShadow: isActive ? '3px 3px 0 var(--red)' : 'none',
                    transition: 'all .15s',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px', marginBottom: '4px' }}>
                    <span className={`pill-badge ${badge.color}`} style={{ fontSize: '10.5px', padding: '2px 8px' }}>
                      {badge.label}
                    </span>
                    <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>{item.gameCode}</span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '2px', lineHeight: 1.25 }}>
                    {item.subject}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                    To: <strong>{item.recipientName || item.recipientEmail}</strong> ({item.recipientEmail})
                  </div>
                </button>
              );
            })}
          </div>

          {/* Preview */}
          <div style={{ overflowY: 'auto', padding: '24px' }}>
            {!selected ? (
              <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                Select an email on the left to read its Kris Kringle notification.
              </div>
            ) : !isRevealed(selected) ? (
              <div className="paper-card" style={{ textAlign: 'center', padding: '42px 24px' }}>
                <Sparkles size={34} color="var(--red)" style={{ margin: '0 auto 12px' }} />
                <h3 className="display" style={{ margin: '0 0 8px', fontSize: '28px' }}>
                  Confidential Assignment for {selected.recipientName}
                </h3>
                <p style={{ color: 'var(--ink-soft)', maxWidth: '42ch', margin: '0 auto 20px' }}>
                  This email contains private Secret Santa pairing or reveal information for{' '}
                  <strong>{selected.recipientEmail}</strong>. Open only if you are testing or are this recipient.
                </p>
                <button
                  type="button"
                  className="btn btn--red"
                  onClick={() => setUnsealedIds((prev) => ({ ...prev, [selected.id]: true }))}
                >
                  <Eye size={16} />
                  <span>Open Confidential Email</span>
                </button>
              </div>
            ) : (
              <div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    marginBottom: '14px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                      From: <strong>{selected.senderLabel}</strong> · To:{' '}
                      <strong>{selected.recipientEmail}</strong>
                    </div>
                    <h3 style={{ margin: '2px 0 0', fontSize: '19px', fontWeight: 700 }}>{selected.subject}</h3>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {isSensitive(selected) && (
                      <button
                        type="button"
                        className="btn btn--small btn--ghost"
                        onClick={() => setUnsealedIds((prev) => ({ ...prev, [selected.id]: false }))}
                      >
                        <EyeOff size={14} />
                        reseal
                      </button>
                    )}
                    <span className="pill-badge pill-badge--ink">
                      <CheckCircle2 size={12} />
                      {selected.deliveryStatus === 'sent'
                        ? 'Delivered to Inbox'
                        : selected.deliveryStatus === 'queued'
                        ? 'Sending...'
                        : selected.deliveryStatus === 'failed'
                        ? 'Delivery Failed'
                        : 'Saved in Mailroom'}
                    </span>
                  </div>
                </div>

                {selected.deliveryStatus === 'failed' && (
                  <div
                    style={{
                      marginBottom: '12px',
                      padding: '10px 14px',
                      borderRadius: '12px',
                      background: 'rgba(201, 4, 25, 0.08)',
                      border: '1px solid rgba(201, 4, 25, 0.25)',
                      color: '#8f0413',
                      fontSize: '13px',
                    }}
                  >
                    <strong>Email failed to reach real inbox:</strong>{' '}
                    {selected.deliveryError ||
                      'Outbound SMTP (ports 587/465) is often blocked on free hosts like Render. Add BREVO_API_KEY + SMTP_FROM for reliable HTTPS email delivery.'}
                  </div>
                )}

                {/* Rendered Kris Kringle email preview */}
                <div
                  style={{
                    borderRadius: '16px',
                    overflow: 'hidden',
                    border: '1px solid var(--paper-3)',
                    background: '#c90419',
                  }}
                >
                  <iframe
                    title={`Email ${selected.id}`}
                    srcDoc={selected.bodyHtml}
                    style={{ width: '100%', height: '480px', border: 0 }}
                  />
                </div>

                {/* Extract magic link if present for 1-click testing */}
                {(() => {
                  const match = selected.bodyText.match(/https?:\/\/[^\s]+\/game\/[A-Z0-9-]+[^\s]*/i);
                  if (!match) return null;
                  const url = new URL(match[0]);
                  const relativePath = `${url.pathname}${url.search}`;
                  return (
                    <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end' }}>
                      <a
                        href={relativePath}
                        onClick={onClose}
                        className="btn btn--small btn--red"
                      >
                        <ExternalLink size={14} />
                        <span>Open Link as {selected.recipientName}</span>
                      </a>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
