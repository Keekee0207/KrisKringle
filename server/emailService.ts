import nodemailer from 'nodemailer';
import { executeSql, queryOne, EmailRow, GameRow } from './db.ts';

export type EmailType =
  | 'JOIN_CONFIRMATION'
  | 'ASSIGNMENT_READY'
  | 'DAILY_TASK'
  | 'TASK_REMINDER'
  | 'EXCHANGE_PHASE_OPEN'
  | 'IDENTITY_REVEAL'
  | 'LOGIN_PIN';

interface SendEmailInput {
  gameId?: number | null;
  gameCode?: string;
  recipientEmail: string;
  recipientName: string;
  emailType: EmailType;
  subject: string;
  heading: string;
  preheader: string;
  bodyParagraphs: string[];
  highlightBox?: { label: string; value: string; subtext?: string };
  ctaLabel?: string;
  ctaUrl?: string;
  senderLabel?: string;
}

export function isBrevoConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY && (process.env.SMTP_USER || process.env.SMTP_FROM));
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export function getEmailTransportName(): 'brevo' | 'resend' | 'smtp' | 'none' {
  if (isBrevoConfigured()) return 'brevo';
  if (isResendConfigured()) return 'resend';
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) return 'smtp';
  return 'none';
}

export function isSmtpConfigured(): boolean {
  return getEmailTransportName() !== 'none';
}

let cachedTransporter: nodemailer.Transporter | null = null;
let cachedTransporterKey = '';

function getTransporter(): nodemailer.Transporter | null {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  const key = `${process.env.SMTP_HOST}:${process.env.SMTP_PORT}:${process.env.SMTP_USER}`;
  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }
  cachedTransporterKey = key;
  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    pool: true,
    connectionTimeout: 7000,
    greetingTimeout: 7000,
    socketTimeout: 10000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return cachedTransporter;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildEmailHtml(input: SendEmailInput): string {
  const paragraphsHtml = input.bodyParagraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;color:#2a2725;font-size:16px;line-height:1.6;">${escapeHtml(p)}</p>`
    )
    .join('');

  const highlightHtml = input.highlightBox
    ? `<div style="margin:20px 0;padding:18px 20px;background:#fffdf8;border:1.5px dashed #c90419;border-radius:12px;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#c90419;margin-bottom:6px;">${escapeHtml(input.highlightBox.label)}</div>
        <div style="font-size:22px;font-weight:700;color:#131111;">${escapeHtml(input.highlightBox.value)}</div>
        ${
          input.highlightBox.subtext
            ? `<div style="margin-top:6px;font-size:13px;color:#5d5853;">${escapeHtml(input.highlightBox.subtext)}</div>`
            : ''
        }
      </div>`
    : '';

  const ctaHtml =
    input.ctaLabel && input.ctaUrl
      ? `<div style="margin:24px 0 12px;">
          <a href="${escapeHtml(input.ctaUrl)}" style="display:inline-block;padding:13px 26px;background:#c90419;color:#fffdf8;text-decoration:none;font-weight:700;font-size:15px;border-radius:999px;">${escapeHtml(input.ctaLabel)} &rarr;</a>
        </div>`
      : '';

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px 12px;background:#c90419;font-family:'Helvetica Neue',Arial,sans-serif;">
    <div style="max-width:580px;margin:0 auto;background:#efe8da;border-radius:18px;padding:32px 28px;border:1px solid #d9d0bf;box-shadow:0 20px 40px rgba(30,0,4,0.28);">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid rgba(201,4,25,0.3);padding-bottom:12px;margin-bottom:22px;">
        <span style="font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#c90419;">KRIS KRINGLE · SECRET SANTA</span>
        <span style="font-size:13px;color:#5d5853;font-style:italic;">${escapeHtml(input.gameCode || 'KRIS KRINGLE')}</span>
      </div>
      <h1 style="margin:0 0 16px;font-size:26px;line-height:1.15;color:#131111;letter-spacing:-0.03em;">${escapeHtml(input.heading)}</h1>
      ${paragraphsHtml}
      ${highlightHtml}
      ${ctaHtml}
      <div style="margin-top:26px;padding-top:14px;border-top:1px solid #d9d0bf;text-align:right;color:#c90419;font-size:16px;font-style:italic;font-weight:600;">
        with love, ${escapeHtml(input.senderLabel || 'your secret santa')} &#10036;
      </div>
    </div>
    <p style="max-width:580px;margin:14px auto 0;text-align:center;color:rgba(255,253,248,0.8);font-size:12px;">
      Sent via Kris Kringle · Secret Santa Mailroom
    </p>
  </body>
</html>`;
}

function parseFromAddress(senderLabel: string): { name: string; email: string } {
  const raw = (process.env.SMTP_FROM || '').trim();
  const match = raw.match(/^(?:.*?)<([^>]+)>$/);
  const email = match
    ? match[1].trim()
    : raw.includes('@')
      ? raw
      : (process.env.SMTP_USER || 'onboarding@resend.dev').trim();

  // Always keep sender display name anonymous (never expose personal names from SMTP_FROM)
  const displayName =
    senderLabel && senderLabel !== 'Kris Kringle'
      ? `Kris Kringle · ${senderLabel}`
      : 'Kris Kringle · Secret Santa';

  return { name: displayName, email };
}

async function deliverInBackground(
  emailRowId: number,
  input: SendEmailInput,
  bodyText: string,
  bodyHtml: string,
  senderLabel: string
): Promise<{ deliveryStatus: string; deliveryError?: string }> {
  let deliveryStatus = 'simulated';
  let smtpMessageId = '';
  let deliveryError: string | undefined;

  try {
    // 1. Prefer HTTPS APIs (Brevo / Resend) because free hosts like Render block outbound SMTP ports 587/465
    if (isBrevoConfigured()) {
      const from = parseFromAddress(senderLabel);
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY!,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: from.name, email: from.email },
          to: [{ email: input.recipientEmail, name: input.recipientName }],
          subject: input.subject,
          htmlContent: bodyHtml,
          textContent: bodyText,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json().catch(() => ({}))) as { messageId?: string; message?: string };
      if (res.ok) {
        deliveryStatus = 'sent';
        smtpMessageId = data.messageId || 'brevo';
      } else {
        deliveryError = data.message || `Brevo API error (${res.status})`;
        console.error('[emailService] Brevo API failed:', res.status, data);
        deliveryStatus = 'failed';
      }
    } else if (isResendConfigured()) {
      const from = parseFromAddress(senderLabel);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY!}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${from.name} <${from.email}>`,
          to: [input.recipientEmail],
          subject: input.subject,
          html: bodyHtml,
          text: bodyText,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (res.ok) {
        deliveryStatus = 'sent';
        smtpMessageId = data.id || 'resend';
      } else {
        deliveryError = data.message || `Resend API error (${res.status})`;
        console.error('[emailService] Resend API failed:', res.status, data);
        deliveryStatus = 'failed';
      }
    } else {
      const transporter = getTransporter();
      if (transporter) {
        const from = parseFromAddress(senderLabel);
        const info = await transporter.sendMail({
          from: `"${from.name}" <${from.email}>`,
          to: `"${input.recipientName}" <${input.recipientEmail}>`,
          subject: input.subject,
          text: bodyText,
          html: bodyHtml,
        });
        deliveryStatus = 'sent';
        smtpMessageId = info.messageId || '';
      }
    }
  } catch (err) {
    deliveryError = err instanceof Error ? err.message : 'Email delivery failed/timed out';
    console.error('[emailService] Email delivery failed/timed out, kept in Mailroom:', err);
    deliveryStatus = 'failed';
  }

  if (deliveryStatus !== 'simulated') {
    await executeSql(
      'UPDATE emails SET delivery_status = ?, smtp_message_id = ?, delivery_error = ? WHERE id = ?',
      [deliveryStatus, smtpMessageId, deliveryError || '', emailRowId]
    ).catch((e) => console.error('[emailService] Status update error:', e));
  }

  return { deliveryStatus, deliveryError };
}

export async function sendAndLogEmail(
  input: SendEmailInput,
  options?: { awaitDelivery?: boolean }
): Promise<EmailRow & { deliveryError?: string }> {
  const senderLabel = input.senderLabel || 'Kris Kringle';
  const bodyText = [
    input.heading,
    '',
    ...input.bodyParagraphs,
    ...(input.highlightBox
      ? ['', `${input.highlightBox.label}: ${input.highlightBox.value}`, input.highlightBox.subtext || '']
      : []),
    ...(input.ctaLabel && input.ctaUrl ? ['', `${input.ctaLabel}: ${input.ctaUrl}`] : []),
    '',
    `-- ${senderLabel}`,
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n');

  const bodyHtml = buildEmailHtml(input);
  const initialStatus = isSmtpConfigured() ? 'queued' : 'simulated';

  const result = await executeSql(
    `INSERT INTO emails (
      game_id, game_code, recipient_email, recipient_name, email_type,
      subject, body_text, body_html, sender_label, delivery_status, smtp_message_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.gameId ?? null,
      input.gameCode || '',
      input.recipientEmail.toLowerCase(),
      input.recipientName,
      input.emailType,
      input.subject,
      bodyText,
      bodyHtml,
      senderLabel,
      initialStatus,
      '',
    ]
  );

  const rowId = result.lastInsertRowid;
  let deliveryError: string | undefined;

  if (isSmtpConfigured()) {
    if (options?.awaitDelivery) {
      const outcome = await deliverInBackground(rowId, input, bodyText, bodyHtml, senderLabel);
      deliveryError = outcome.deliveryError;
    } else {
      // Dispatch external email asynchronously so multi-recipient API responses return immediately!
      setImmediate(() => {
        void deliverInBackground(rowId, input, bodyText, bodyHtml, senderLabel);
      });
    }
  }

  const row = (await queryOne<EmailRow>('SELECT * FROM emails WHERE id = ?', [rowId])) as EmailRow;
  return { ...row, deliveryError };
}

export function getAppBaseUrl(): string {
  return process.env.APP_URL || 'http://localhost:5173';
}

export function formatBudget(game: Pick<GameRow, 'currency' | 'budget_min' | 'budget_max'>): string {
  return `${game.currency}${game.budget_min} – ${game.currency}${game.budget_max}`;
}
