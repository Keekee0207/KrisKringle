import express, { Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';

if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}

import {
  initDb,
  isTursoConfigured,
  queryAll,
  queryOne,
  executeSql,
  executeBatch,
  GameRow,
  ParticipantRow,
  TaskRow,
  EmailRow,
  UserRow,
  generateGameCode,
  generateToken,
  generatePin,
  normalizeEmail,
  hashPassword,
  verifyPassword,
} from './db.ts';
import { generateDerangement } from './secretSanta.ts';
import {
  sendAndLogEmail,
  isSmtpConfigured,
  getEmailTransportName,
  getAppBaseUrl,
  formatBudget,
} from './emailService.ts';
import { runMorningTaskReminders } from './reminders.ts';
import {
  getGoogleClientId,
  isGoogleAuthConfigured,
  verifyGoogleIdToken,
  GoogleUserProfile,
} from './googleAuth.ts';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const SESSION_SECRET = process.env.SESSION_SECRET || 'kris-kringle-secret-santa-2026-dev-key';

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser(SESSION_SECRET));

interface SessionMap {
  [gameCode: string]: {
    participantId?: number;
    accessToken?: string;
    organizerToken?: string;
    email?: string;
  };
}

function readSessionMap(req: Request): SessionMap {
  try {
    const raw = req.signedCookies?.kk_sessions;
    if (!raw) return {};
    return JSON.parse(raw) as SessionMap;
  } catch {
    return {};
  }
}

let lastObservedBaseUrl: string | null = null;

function getBaseUrlForRequest(req: Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/$/, '');
  if (configured && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured)) {
    return configured;
  }
  const protoHeader = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const hostHeader = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
  if (hostHeader) {
    const proto = protoHeader || req.protocol || 'http';
    const url = `${proto}://${hostHeader}`;
    if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) {
      lastObservedBaseUrl = url;
    }
    return url;
  }
  return lastObservedBaseUrl || getAppBaseUrl();
}

function getCookieOptions(req: Request, maxAge?: number) {
  const protoHeader = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const isHttps = req.secure || protoHeader === 'https';
  return {
    httpOnly: true,
    signed: true,
    sameSite: 'lax' as const,
    secure: isHttps,
    path: '/',
    ...(maxAge !== undefined ? { maxAge } : {}),
  };
}

function writeSessionMap(req: Request, res: Response, map: SessionMap, activeEmail?: string) {
  const opts = getCookieOptions(req, 1000 * 60 * 60 * 24 * 60);
  res.cookie('kk_sessions', JSON.stringify(map), opts);
  if (activeEmail) {
    res.cookie('kk_email', activeEmail, opts);
  }
}

function readUserSession(req: Request): GoogleUserProfile | null {
  try {
    const raw = req.signedCookies?.kk_user;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleUserProfile>;
    if (!parsed.email || !parsed.name) return null;
    return {
      email: String(parsed.email).trim().toLowerCase(),
      name: String(parsed.name).trim(),
      picture: String(parsed.picture || '').trim(),
      sub: String(parsed.sub || parsed.email).trim(),
    };
  } catch {
    return null;
  }
}

function writeUserSession(req: Request, res: Response, user: GoogleUserProfile) {
  const cookieOpts = getCookieOptions(req, 1000 * 60 * 60 * 24 * 60);
  res.cookie('kk_user', JSON.stringify(user), cookieOpts);
  res.cookie('kk_email', user.email, cookieOpts);
}

async function getGameByCode(code: string): Promise<GameRow | undefined> {
  return queryOne<GameRow>('SELECT * FROM games WHERE code = ?', [code.trim().toUpperCase()]);
}

function resolveAuthFromList(
  req: Request,
  game: GameRow,
  participants: ParticipantRow[]
): {
  participant: ParticipantRow | null;
  isOrganizer: boolean;
} {
  const tokenFromHeader = (req.headers['x-access-token'] as string | undefined) || '';
  const tokenFromQuery = (req.query.token as string | undefined) || '';
  const explicitToken = tokenFromHeader || tokenFromQuery;

  if (explicitToken) {
    if (explicitToken === game.organizer_token) {
      const orgParticipant = participants.find((p) => Boolean(p.is_organizer)) ?? null;
      return { participant: orgParticipant, isOrganizer: true };
    }
    const p = participants.find((row) => row.access_token === explicitToken);
    if (p) {
      return { participant: p, isOrganizer: Boolean(p.is_organizer) };
    }
  }

  const sessions = readSessionMap(req);
  const entry = sessions[game.code];
  if (entry) {
    if (entry.accessToken) {
      const p = participants.find((row) => row.access_token === entry.accessToken);
      if (p) {
        return {
          participant: p,
          isOrganizer: Boolean(p.is_organizer) || entry.organizerToken === game.organizer_token,
        };
      }
    }
    if (entry.organizerToken && entry.organizerToken === game.organizer_token) {
      return { participant: null, isOrganizer: true };
    }
  }

  const googleUser = readUserSession(req);
  if (googleUser?.email) {
    const emailLower = googleUser.email.toLowerCase();
    const isOrgByEmail = game.organizer_email.toLowerCase() === emailLower;
    const p = participants.find((row) => row.email.toLowerCase() === emailLower);
    if (p) {
      return {
        participant: p,
        isOrganizer: Boolean(p.is_organizer) || isOrgByEmail,
      };
    }
    if (isOrgByEmail) {
      return { participant: null, isOrganizer: true };
    }
  }

  return { participant: null, isOrganizer: false };
}

async function resolveAuth(
  req: Request,
  game: GameRow
): Promise<{
  participant: ParticipantRow | null;
  isOrganizer: boolean;
}> {
  const tokenFromHeader = (req.headers['x-access-token'] as string | undefined) || '';
  const tokenFromQuery = (req.query.token as string | undefined) || '';
  const explicitToken = tokenFromHeader || tokenFromQuery;

  if (explicitToken) {
    if (explicitToken === game.organizer_token) {
      const orgParticipant = await queryOne<ParticipantRow>(
        'SELECT * FROM participants WHERE game_id = ? AND is_organizer = 1',
        [game.id]
      );
      return { participant: orgParticipant ?? null, isOrganizer: true };
    }
    const p = await queryOne<ParticipantRow>(
      'SELECT * FROM participants WHERE game_id = ? AND access_token = ?',
      [game.id, explicitToken]
    );
    if (p) {
      return { participant: p, isOrganizer: Boolean(p.is_organizer) };
    }
  }

  const sessions = readSessionMap(req);
  const entry = sessions[game.code];
  if (entry) {
    if (entry.accessToken) {
      const p = await queryOne<ParticipantRow>(
        'SELECT * FROM participants WHERE game_id = ? AND access_token = ?',
        [game.id, entry.accessToken]
      );
      if (p) {
        return {
          participant: p,
          isOrganizer: Boolean(p.is_organizer) || entry.organizerToken === game.organizer_token,
        };
      }
    }
    if (entry.organizerToken && entry.organizerToken === game.organizer_token) {
      return { participant: null, isOrganizer: true };
    }
  }

  const googleUser = readUserSession(req);
  if (googleUser?.email) {
    const emailLower = googleUser.email.toLowerCase();
    const isOrgByEmail = game.organizer_email.toLowerCase() === emailLower;
    const p = await queryOne<ParticipantRow>(
      'SELECT * FROM participants WHERE game_id = ? AND LOWER(email) = LOWER(?)',
      [game.id, emailLower]
    );
    if (p) {
      return {
        participant: p,
        isOrganizer: Boolean(p.is_organizer) || isOrgByEmail,
      };
    }
    if (isOrgByEmail) {
      return { participant: null, isOrganizer: true };
    }
  }

  return { participant: null, isOrganizer: false };
}

function sanitizeGamePublic(game: GameRow) {
  return {
    id: game.id,
    code: game.code,
    name: game.name,
    description: game.description,
    currency: game.currency,
    budgetMin: Number(game.budget_min),
    budgetMax: Number(game.budget_max),
    startDate: game.start_date,
    exchangeDate: game.exchange_date,
    organizerName: game.organizer_name,
    organizerParticipates: Boolean(game.organizer_participates),
    status: game.status,
    assignedAt: game.assigned_at,
    exchangeOpenedAt: game.exchange_opened_at,
    revealedAt: game.revealed_at,
    createdAt: game.created_at,
  };
}

// Health & config
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    smtpConfigured: isSmtpConfigured(),
    emailTransport: getEmailTransportName(),
    tursoConfigured: isTursoConfigured(),
    googleConfigured: isGoogleAuthConfigured(),
    now: new Date().toISOString(),
  });
});

// Auth session info & Google Sign-In
app.get('/api/auth/me', (req, res) => {
  const user = readUserSession(req);
  res.json({
    user: user
      ? {
          email: user.email,
          name: user.name,
          picture: user.picture,
        }
      : null,
    googleClientId: getGoogleClientId() || null,
    googleConfigured: isGoogleAuthConfigured(),
  });
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
    if (!credential) {
      res.status(400).json({ error: 'Missing Google sign-in credential.' });
      return;
    }

    const user = await verifyGoogleIdToken(credential);
    writeUserSession(req, res, user);
    res.json({
      ok: true,
      user: {
        email: user.email,
        name: user.name,
        picture: user.picture,
      },
    });
  } catch (err) {
    console.error('POST /api/auth/google error:', err);
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Google Sign-In failed.',
    });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const emailRaw = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');

    if (!name || !emailRaw || !password) {
      res.status(400).json({ error: 'Name, email ID, and password are required.' });
      return;
    }

    const email = normalizeEmail(emailRaw);
    if (!email.includes('@') || !email.includes('.')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const existing = await queryOne<UserRow>('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email ID already exists. Please sign in.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const result = await executeSql(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );

    const profile: GoogleUserProfile = {
      email,
      name,
      picture: '',
      sub: String(result.lastInsertRowid),
    };
    writeUserSession(req, res, profile);

    res.status(201).json({
      ok: true,
      user: { email: profile.email, name: profile.name, picture: '' },
    });
  } catch (err) {
    console.error('POST /api/auth/register error:', err);
    res.status(500).json({ error: 'Failed to create account.' });
  }
});

app.post('/api/auth/signin', async (req, res) => {
  try {
    const emailRaw = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');

    if (!emailRaw || !password) {
      res.status(400).json({ error: 'Email ID and password are required.' });
      return;
    }

    const email = normalizeEmail(emailRaw);
    const userRow = await queryOne<UserRow>('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email]);

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Incorrect email ID or password.' });
      return;
    }

    const profile: GoogleUserProfile = {
      email: userRow.email,
      name: userRow.name,
      picture: '',
      sub: String(userRow.id),
    };
    writeUserSession(req, res, profile);

    res.json({
      ok: true,
      user: { email: profile.email, name: profile.name, picture: '' },
    });
  } catch (err) {
    console.error('POST /api/auth/signin error:', err);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  const clearOpts = getCookieOptions(req);
  res.clearCookie('kk_user', clearOpts);
  res.clearCookie('kk_email', clearOpts);
  res.clearCookie('kk_sessions', clearOpts);
  res.json({ ok: true });
});

app.get('/api/stats', async (_req, res) => {
  try {
    const [g, t, e, u] = await Promise.all([
      queryOne<{ c: number }>('SELECT COUNT(*) as c FROM games'),
      queryOne<{ c: number }>('SELECT COUNT(*) as c FROM tasks'),
      queryOne<{ c: number }>('SELECT COUNT(*) as c FROM emails'),
      queryOne<{ c: number }>('SELECT COUNT(*) as c FROM users'),
    ]);
    res.json({
      gamesCount: Number(g?.c ?? 0),
      tasksCount: Number(t?.c ?? 0),
      emailsCount: Number(e?.c ?? 0),
      usersCount: Number(u?.c ?? 0),
      tursoConfigured: isTursoConfigured(),
      smtpConfigured: isSmtpConfigured(),
    });
  } catch (err) {
    console.error('GET /api/stats error:', err);
    res.status(500).json({ error: 'Failed to load stats.' });
  }
});

// Create a new Kris Kringle game
app.post('/api/games', async (req, res) => {
  try {
    const {
      groupName,
      description = '',
      creatorName,
      creatorEmail,
      creatorParticipates = true,
      creatorGiftHint = '',
      currency = '$',
      budgetMin = 15,
      budgetMax = 40,
      startDate,
      exchangeDate,
    } = req.body || {};

    if (!groupName?.trim() || !creatorName?.trim() || !creatorEmail?.trim()) {
      res.status(400).json({ error: 'Group name, your name, and your email are required.' });
      return;
    }

    const emailClean = normalizeEmail(creatorEmail);
    if (!emailClean.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const minB = Math.max(0, Number(budgetMin) || 0);
    const maxB = Math.max(minB, Number(budgetMax) || minB);
    const today = new Date().toISOString().slice(0, 10);
    const defaultExchange = `${new Date().getFullYear()}-12-25`;
    const sDate = startDate || today;
    const eDate = exchangeDate || defaultExchange;

    let code = generateGameCode();
    while (await getGameByCode(code)) {
      code = generateGameCode();
    }

    const organizerToken = generateToken();
    const gameResult = await executeSql(
      `INSERT INTO games (
        code, name, description, currency, budget_min, budget_max,
        start_date, exchange_date, organizer_name, organizer_email,
        organizer_participates, organizer_token, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'registration')`,
      [
        code,
        groupName.trim(),
        String(description || '').trim(),
        String(currency || '$').slice(0, 4),
        minB,
        maxB,
        sDate,
        eDate,
        creatorName.trim(),
        emailClean,
        creatorParticipates ? 1 : 0,
        organizerToken,
      ]
    );

    const gameId = gameResult.lastInsertRowid;
    const game = (await queryOne<GameRow>('SELECT * FROM games WHERE id = ?', [gameId]))!;

    let accessToken = organizerToken;
    const accessPin = generatePin();
    let participantId: number | undefined;

    if (creatorParticipates) {
      accessToken = generateToken();
      const pRes = await executeSql(
        `INSERT INTO participants (
          game_id, name, email, gift_hint, is_organizer, access_token, access_pin
        ) VALUES (?, ?, ?, ?, 1, ?, ?)`,
        [gameId, creatorName.trim(), emailClean, String(creatorGiftHint || '').trim(), accessToken, accessPin]
      );
      participantId = pRes.lastInsertRowid;
    }

    const sessions = readSessionMap(req);
    sessions[code] = {
      participantId,
      accessToken: creatorParticipates ? accessToken : undefined,
      organizerToken,
      email: emailClean,
    };
    writeSessionMap(req, res, sessions, emailClean);

    const baseUrl = getBaseUrlForRequest(req);
    const inviteUrl = `${baseUrl}/join/${code}`;
    const magicUrl = `${baseUrl}/game/${code}?token=${accessToken}`;

    await sendAndLogEmail({
      gameId,
      gameCode: code,
      recipientEmail: emailClean,
      recipientName: creatorName.trim(),
      emailType: 'JOIN_CONFIRMATION',
      subject: `[${code}] Your Kris Kringle group "${game.name}" is ready!`,
      heading: `Welcome to ${game.name}!`,
      preheader: `Share invite code ${code} with your group.`,
      bodyParagraphs: [
        `You've created the "${game.name}" Kris Kringle exchange${creatorParticipates ? ' and joined as a player' : ' as the organizer'}.`,
        `Gift Budget: ${formatBudget(game)} · Starts: ${game.start_date} · Final Gift Exchange: ${game.exchange_date}.`,
        `Share the invitation link below with friends, classmates, or colleagues so they can join before you click "Assign Someone".`,
      ],
      highlightBox: {
        label: 'INVITE CODE & PERSONAL ACCESS PIN',
        value: `${code}  ·  PIN: ${accessPin}`,
        subtext: `Invite link: ${inviteUrl}`,
      },
      ctaLabel: 'Open Game Dashboard',
      ctaUrl: magicUrl,
      senderLabel: 'Kris Kringle',
    });

    res.status(201).json({
      game: sanitizeGamePublic(game),
      inviteUrl,
      magicUrl,
      accessToken,
      accessPin,
      participantId: participantId ?? null,
    });
  } catch (err) {
    console.error('POST /api/games error:', err);
    res.status(500).json({ error: 'Failed to create Kris Kringle game.' });
  }
});

// Get public game lobby details for joining
app.get('/api/games/:code', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game code not found. Double check the invitation code!' });
      return;
    }

    const [participants, auth] = await Promise.all([
      queryAll<{
        id: number;
        name: string;
        is_organizer: number;
        joined_at: string;
      }>('SELECT id, name, is_organizer, joined_at FROM participants WHERE game_id = ? ORDER BY id ASC', [
        game.id,
      ]),
      resolveAuth(req, game),
    ]);

    res.json({
      game: sanitizeGamePublic(game),
      participantCount: participants.length,
      participants: participants.map((p) => ({
        id: Number(p.id),
        name: p.name,
        isOrganizer: Boolean(p.is_organizer),
        joinedAt: p.joined_at,
      })),
      isAuthenticated: Boolean(auth.participant || auth.isOrganizer),
      isOrganizer: auth.isOrganizer,
    });
  } catch (err) {
    console.error('GET /api/games/:code error:', err);
    res.status(500).json({ error: 'Failed to load game lobby.' });
  }
});

// Join an existing game via link or code
app.post('/api/games/:code/join', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game code not found.' });
      return;
    }

    if (game.status !== 'registration') {
      res.status(400).json({
        error: 'Registration is closed because Secret Santa assignments have already been drawn!',
      });
      return;
    }

    const { name, email, giftHint = '' } = req.body || {};
    if (!name?.trim() || !email?.trim()) {
      res.status(400).json({ error: 'Name and email address are required to join.' });
      return;
    }

    const emailClean = normalizeEmail(email);
    if (!emailClean.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const existing = await queryOne<ParticipantRow>(
      'SELECT * FROM participants WHERE game_id = ? AND email = ?',
      [game.id, emailClean]
    );

    if (existing) {
      res.status(409).json({
        error: 'This email is already registered in this group! Use Sign In with your email and PIN.',
      });
      return;
    }

    const accessToken = generateToken();
    const accessPin = generatePin();
    const isOrg = emailClean === game.organizer_email ? 1 : 0;

    const result = await executeSql(
      `INSERT INTO participants (
        game_id, name, email, gift_hint, is_organizer, access_token, access_pin
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [game.id, name.trim(), emailClean, String(giftHint || '').trim(), isOrg, accessToken, accessPin]
    );

    const participantId = result.lastInsertRowid;

    const sessions = readSessionMap(req);
    sessions[game.code] = {
      participantId,
      accessToken,
      organizerToken: isOrg ? game.organizer_token : undefined,
      email: emailClean,
    };
    writeSessionMap(req, res, sessions, emailClean);

    const baseUrl = getBaseUrlForRequest(req);
    const magicUrl = `${baseUrl}/game/${game.code}?token=${accessToken}`;

    await sendAndLogEmail({
      gameId: game.id,
      gameCode: game.code,
      recipientEmail: emailClean,
      recipientName: name.trim(),
      emailType: 'JOIN_CONFIRMATION',
      subject: `[${game.code}] You joined "${game.name}" Kris Kringle!`,
      heading: `You're on the Nice List for ${game.name}!`,
      preheader: `Welcome! Budget ${formatBudget(game)}, exchange on ${game.exchange_date}.`,
      bodyParagraphs: [
        `Hi ${name.trim()}, you've successfully joined "${game.name}" organized by ${game.organizer_name}.`,
        `Agreed Gift Budget: ${formatBudget(game)} · Game Starts: ${game.start_date} · Final Gift Exchange: ${game.exchange_date}.`,
        `Once everyone joins and ${game.organizer_name} initiates Secret Santa assignments, you'll receive an email with your confidential assigned person.`,
      ],
      highlightBox: {
        label: 'YOUR SECRET ACCESS PIN',
        value: accessPin,
        subtext: `Keep this PIN handy to sign back into ${game.code} anytime.`,
      },
      ctaLabel: 'View Group Dashboard',
      ctaUrl: magicUrl,
      senderLabel: 'Kris Kringle',
    });

    res.status(201).json({
      participant: {
        id: participantId,
        name: name.trim(),
        email: emailClean,
        giftHint: String(giftHint || '').trim(),
      },
      accessToken,
      accessPin,
      magicUrl,
    });
  } catch (err) {
    console.error('POST /api/games/:code/join error:', err);
    res.status(500).json({ error: 'Failed to join game.' });
  }
});

// Login via email + gameCode + PIN (or magic token), or request a login email
app.post('/api/auth/login', async (req, res) => {
  try {
    const { gameCode, email, pin, token, sendPinEmail } = req.body || {};
    if (!gameCode?.trim()) {
      res.status(400).json({ error: 'Game code is required.' });
      return;
    }

    const game = await getGameByCode(gameCode);
    if (!game) {
      res.status(404).json({ error: 'Game code not found.' });
      return;
    }

    if (token) {
      if (token === game.organizer_token) {
        const p = await queryOne<ParticipantRow>(
          'SELECT * FROM participants WHERE game_id = ? AND is_organizer = 1',
          [game.id]
        );
        const sessions = readSessionMap(req);
        sessions[game.code] = {
          participantId: p ? Number(p.id) : undefined,
          accessToken: p?.access_token,
          organizerToken: game.organizer_token,
          email: game.organizer_email,
        };
        writeSessionMap(req, res, sessions, game.organizer_email);
        res.json({ ok: true, gameCode: game.code });
        return;
      }

      const p = await queryOne<ParticipantRow>(
        'SELECT * FROM participants WHERE game_id = ? AND access_token = ?',
        [game.id, token]
      );

      if (!p) {
        res.status(401).json({ error: 'Invalid or expired access link.' });
        return;
      }
      const sessions = readSessionMap(req);
      sessions[game.code] = {
        participantId: Number(p.id),
        accessToken: p.access_token,
        organizerToken: p.is_organizer ? game.organizer_token : undefined,
        email: p.email,
      };
      writeSessionMap(req, res, sessions, p.email);
      res.json({ ok: true, gameCode: game.code });
      return;
    }

    if (!email?.trim()) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }
    const emailClean = normalizeEmail(email);

    const participant = await queryOne<ParticipantRow>(
      'SELECT * FROM participants WHERE game_id = ? AND email = ?',
      [game.id, emailClean]
    );

    if (!participant && emailClean !== game.organizer_email) {
      res.status(404).json({ error: 'No participant with that email was found in this game.' });
      return;
    }

    if (sendPinEmail) {
      const baseUrl = getBaseUrlForRequest(req);
      const targetToken = participant ? participant.access_token : game.organizer_token;
      const targetPin = participant ? participant.access_pin : game.organizer_token.slice(0, 6).toUpperCase();
      const targetName = participant ? participant.name : game.organizer_name;

      await sendAndLogEmail({
        gameId: game.id,
        gameCode: game.code,
        recipientEmail: emailClean,
        recipientName: targetName,
        emailType: 'LOGIN_PIN',
        subject: `[${game.code}] Your Kris Kringle sign-in link & PIN`,
        heading: `Sign in to ${game.name}`,
        preheader: `Your access PIN is ${targetPin}`,
        bodyParagraphs: [
          `Someone requested a sign-in link for your Kris Kringle dashboard in "${game.name}".`,
          `Use the button below for instant access or enter your 6-character PIN.`,
        ],
        highlightBox: {
          label: 'YOUR ACCESS PIN',
          value: targetPin,
        },
        ctaLabel: 'Enter My Dashboard',
        ctaUrl: `${baseUrl}/game/${game.code}?token=${targetToken}`,
        senderLabel: 'Kris Kringle',
      });

      res.json({ ok: true, pinEmailSent: true });
      return;
    }

    if (!pin?.trim()) {
      res.status(400).json({ error: 'Access PIN is required (or request a sign-in link by email).' });
      return;
    }

    const cleanPin = pin.trim().toUpperCase();
    const validPin = participant
      ? participant.access_pin.toUpperCase() === cleanPin
      : game.organizer_token.slice(0, 6).toUpperCase() === cleanPin;

    if (!validPin) {
      res.status(401).json({ error: 'Incorrect Access PIN. Check your welcome email or Kris Kringle Mailroom.' });
      return;
    }

    const sessions = readSessionMap(req);
    sessions[game.code] = {
      participantId: participant ? Number(participant.id) : undefined,
      accessToken: participant?.access_token,
      organizerToken:
        participant?.is_organizer || emailClean === game.organizer_email ? game.organizer_token : undefined,
      email: emailClean,
    };
    writeSessionMap(req, res, sessions, emailClean);

    res.json({ ok: true, gameCode: game.code });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

// List active games for the currently signed-in browser session
app.get('/api/my-games', async (req, res) => {
  try {
    const sessions = readSessionMap(req);
    const googleUser = readUserSession(req);
    const activeEmail =
      googleUser?.email || (req.signedCookies?.kk_email as string | undefined) || '';
    const codes = Object.keys(sessions).map((c) => c.trim().toUpperCase()).filter(Boolean);

    const clauses: string[] = [];
    const args: Array<string> = [];
    if (codes.length > 0) {
      clauses.push(`g.code IN (${codes.map(() => '?').join(', ')})`);
      args.push(...codes);
    }
    if (googleUser?.email) {
      clauses.push('LOWER(g.organizer_email) = LOWER(?)');
      clauses.push('LOWER(p.email) = LOWER(?)');
      args.push(googleUser.email, googleUser.email);
    }

    const combinedGames =
      clauses.length > 0
        ? await queryAll<GameRow>(
            `SELECT DISTINCT g.*
             FROM games g
             LEFT JOIN participants p ON p.game_id = g.id
             WHERE ${clauses.join(' OR ')}
             ORDER BY g.created_at DESC`,
            args
          )
        : [];

    const mergedMap = new Map<string, GameRow>();
    for (const g of combinedGames) {
      mergedMap.set(g.code, g);
    }

    const result: Array<{
      code: string;
      name: string;
      status: string;
      exchangeDate: string;
      budget: string;
      role: string;
    }> = [];

    for (const game of mergedMap.values()) {
      const entry = sessions[game.code];
      const isOrganizer =
        entry?.organizerToken === game.organizer_token ||
        (Boolean(googleUser?.email) &&
          game.organizer_email.toLowerCase() === googleUser!.email.toLowerCase());
      const role = isOrganizer
        ? game.organizer_participates
          ? 'Organizer & Player'
          : 'Organizer'
        : 'Participant';
      result.push({
        code: game.code,
        name: game.name,
        status: game.status,
        exchangeDate: game.exchange_date,
        budget: formatBudget(game),
        role,
      });
    }

    res.json({
      activeEmail,
      user: googleUser
        ? { email: googleUser.email, name: googleUser.name, picture: googleUser.picture }
        : null,
      games: result,
    });
  } catch (err) {
    console.error('GET /api/my-games error:', err);
    res.status(500).json({ error: 'Failed to load active games.' });
  }
});

// Confidential Participant & Organizer Dashboard
app.get('/api/games/:code/dashboard', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const allParticipants = await queryAll<ParticipantRow>(
      'SELECT * FROM participants WHERE game_id = ? ORDER BY id ASC',
      [game.id]
    );

    const auth = resolveAuthFromList(req, game, allParticipants);
    if (!auth.participant && !auth.isOrganizer) {
      res.status(401).json({ error: 'Please sign in with your email and PIN or magic link to view this game.' });
      return;
    }

    if (req.query.token) {
      const sessions = readSessionMap(req);
      sessions[game.code] = {
        participantId: auth.participant ? Number(auth.participant.id) : undefined,
        accessToken: auth.participant?.access_token,
        organizerToken: auth.isOrganizer ? game.organizer_token : undefined,
        email: auth.participant?.email || game.organizer_email,
      };
      writeSessionMap(req, res, sessions, auth.participant?.email || game.organizer_email);
    }

    const today = new Date().toISOString().slice(0, 10);

    const needsParticipantData = Boolean(auth.participant && game.status !== 'registration');
    const myId = auth.participant ? Number(auth.participant.id) : 0;

    const [assignment, rawSent, rawReceived, taskCounts, allAssignments] = await Promise.all([
      needsParticipantData
        ? queryOne<{ giftee_id: number }>(
            'SELECT giftee_id FROM assignments WHERE game_id = ? AND santa_id = ?',
            [game.id, myId]
          )
        : Promise.resolve(undefined),
      needsParticipantData
        ? queryAll<TaskRow>(
            'SELECT * FROM tasks WHERE game_id = ? AND santa_id = ? ORDER BY day_number DESC, id DESC',
            [game.id, myId]
          )
        : Promise.resolve([] as TaskRow[]),
      needsParticipantData
        ? queryAll<TaskRow>(
            'SELECT * FROM tasks WHERE game_id = ? AND giftee_id = ? ORDER BY day_number DESC, id DESC',
            [game.id, myId]
          )
        : Promise.resolve([] as TaskRow[]),
      auth.isOrganizer
        ? queryAll<{ santa_id: number; total: number; today_count: number }>(
            `SELECT santa_id,
                    COUNT(*) as total,
                    SUM(CASE WHEN date(created_at) = ? THEN 1 ELSE 0 END) as today_count
             FROM tasks
             WHERE game_id = ?
             GROUP BY santa_id`,
            [today, game.id]
          )
        : Promise.resolve([] as Array<{ santa_id: number; total: number; today_count: number }>),
      game.status === 'revealed'
        ? queryAll<{ santa_id: number; giftee_id: number }>(
            'SELECT santa_id, giftee_id FROM assignments WHERE game_id = ?',
            [game.id]
          )
        : Promise.resolve([] as Array<{ santa_id: number; giftee_id: number }>),
    ]);

    let myGiftee: { id: number; name: string; email: string; giftHint: string } | null = null;
    let sentTasks: Array<Omit<TaskRow, 'santa_id' | 'giftee_id'>> = [];
    let receivedTasks: Array<{
      id: number;
      dayNumber: number;
      title: string;
      message: string;
      clueHint: string;
      completed: boolean;
      completedAt: string | null;
      gifteeReply: string;
      repliedAt: string | null;
      createdAt: string;
      senderName?: string;
    }> = [];

    if (needsParticipantData) {
      if (assignment) {
        const g = allParticipants.find((p) => Number(p.id) === Number(assignment.giftee_id));
        if (g) {
          myGiftee = {
            id: Number(g.id),
            name: g.name,
            email: g.email,
            giftHint: g.gift_hint,
          };
        }
      }

      sentTasks = rawSent.map((t) => ({
        id: Number(t.id),
        game_id: Number(t.game_id),
        day_number: Number(t.day_number),
        title: t.title,
        message: t.message,
        clue_hint: t.clue_hint,
        completed: Number(t.completed),
        completed_at: t.completed_at,
        giftee_reply: t.giftee_reply,
        replied_at: t.replied_at,
        created_at: t.created_at,
      }));

      receivedTasks = rawReceived.map((t) => {
        const item: (typeof receivedTasks)[number] = {
          id: Number(t.id),
          dayNumber: Number(t.day_number),
          title: t.title,
          message: t.message,
          clueHint: t.clue_hint,
          completed: Boolean(t.completed),
          completedAt: t.completed_at,
          gifteeReply: t.giftee_reply,
          repliedAt: t.replied_at,
          createdAt: t.created_at,
        };
        if (game.status === 'revealed') {
          const sender = allParticipants.find((p) => Number(p.id) === Number(t.santa_id));
          item.senderName = sender?.name;
        }
        return item;
      });
    }

    let organizerStats: Array<{
      id: number;
      name: string;
      email: string;
      isOrganizer: boolean;
      tasksSentCount: number;
      hasTaskToday: boolean;
      hasGuessed: boolean;
      giftReady: boolean;
      accessPin?: string;
    }> | null = null;

    if (auth.isOrganizer) {
      const countMap = new Map(taskCounts.map((r) => [Number(r.santa_id), r]));

      organizerStats = allParticipants.map((p) => {
        const stats = countMap.get(Number(p.id));
        return {
          id: Number(p.id),
          name: p.name,
          email: p.email,
          isOrganizer: Boolean(p.is_organizer),
          tasksSentCount: Number(stats?.total ?? 0),
          hasTaskToday: Number(stats?.today_count ?? 0) > 0,
          hasGuessed: p.guessed_santa_id !== null,
          giftReady: Boolean(p.gift_ready),
          accessPin: game.status === 'registration' ? p.access_pin : undefined,
        };
      });
    }

    let reveal: {
      mySanta: { id: number; name: string; email: string } | null;
      guessedCorrectly: boolean | null;
      pairings: Array<{
        santaId: number;
        santaName: string;
        gifteeId: number;
        gifteeName: string;
        gifteeGuessedName: string | null;
        correctGuess: boolean;
      }>;
    } | null = null;

    if (game.status === 'revealed') {
      let mySanta: { id: number; name: string; email: string } | null = null;
      let guessedCorrectly: boolean | null = null;

      if (auth.participant) {
        const incoming = allAssignments.find((a) => Number(a.giftee_id) === Number(auth.participant!.id));
        if (incoming) {
          const s = allParticipants.find((p) => Number(p.id) === Number(incoming.santa_id));
          if (s) {
            mySanta = { id: Number(s.id), name: s.name, email: s.email };
            guessedCorrectly = Number(auth.participant.guessed_santa_id) === Number(s.id);
          }
        }
      }

      const pairings = allAssignments.map((a) => {
        const santa = allParticipants.find((p) => Number(p.id) === Number(a.santa_id))!;
        const giftee = allParticipants.find((p) => Number(p.id) === Number(a.giftee_id))!;
        const guessed = giftee.guessed_santa_id
          ? allParticipants.find((p) => Number(p.id) === Number(giftee.guessed_santa_id))?.name || null
          : null;
        return {
          santaId: Number(santa.id),
          santaName: santa.name,
          gifteeId: Number(giftee.id),
          gifteeName: giftee.name,
          gifteeGuessedName: guessed,
          correctGuess: Number(giftee.guessed_santa_id) === Number(santa.id),
        };
      });

      reveal = { mySanta, guessedCorrectly, pairings };
    }

    const baseUrl = getBaseUrlForRequest(req);

    res.json({
      game: sanitizeGamePublic(game),
      inviteUrl: `${baseUrl}/join/${game.code}`,
      isOrganizer: auth.isOrganizer,
      me: auth.participant
        ? {
            id: Number(auth.participant.id),
            name: auth.participant.name,
            email: auth.participant.email,
            giftHint: auth.participant.gift_hint,
            isOrganizer: Boolean(auth.participant.is_organizer),
            guessedSantaId: auth.participant.guessed_santa_id
              ? Number(auth.participant.guessed_santa_id)
              : null,
            giftReady: Boolean(auth.participant.gift_ready),
            giftOpened: Boolean(auth.participant.gift_opened),
            accessPin: auth.participant.access_pin,
          }
        : null,
      participants: allParticipants.map((p) => ({
        id: Number(p.id),
        name: p.name,
        giftHint: p.gift_hint,
        isOrganizer: Boolean(p.is_organizer),
        joinedAt: p.joined_at,
      })),
      myGiftee,
      sentTasks,
      receivedTasks,
      organizerStats,
      reveal,
    });
  } catch (err) {
    console.error('GET /api/games/:code/dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard.' });
  }
});

// Update game configuration (Organizer only)
app.patch('/api/games/:code/config', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = await resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the game organizer can update configuration.' });
      return;
    }

    const { name, description, currency, budgetMin, budgetMax, startDate, exchangeDate } = req.body || {};
    const minB = budgetMin !== undefined ? Math.max(0, Number(budgetMin)) : Number(game.budget_min);
    const maxB = budgetMax !== undefined ? Math.max(minB, Number(budgetMax)) : Number(game.budget_max);

    await executeSql(
      `UPDATE games
       SET name = ?, description = ?, currency = ?, budget_min = ?, budget_max = ?, start_date = ?, exchange_date = ?
       WHERE id = ?`,
      [
        name?.trim() || game.name,
        description !== undefined ? String(description).trim() : game.description,
        currency ? String(currency).slice(0, 4) : game.currency,
        minB,
        maxB,
        startDate || game.start_date,
        exchangeDate || game.exchange_date,
        game.id,
      ]
    );

    const updated = (await queryOne<GameRow>('SELECT * FROM games WHERE id = ?', [game.id]))!;
    res.json({ game: sanitizeGamePublic(updated) });
  } catch (err) {
    console.error('PATCH /api/games/:code/config error:', err);
    res.status(500).json({ error: 'Failed to update game settings.' });
  }
});

// Update my own gift hint / wishlist
app.patch('/api/games/:code/me', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = await resolveAuth(req, game);
    if (!auth.participant) {
      res.status(401).json({ error: 'Not authenticated as a participant.' });
      return;
    }

    const { giftHint, giftReady } = req.body || {};
    if (giftHint !== undefined) {
      await executeSql('UPDATE participants SET gift_hint = ? WHERE id = ?', [
        String(giftHint).trim(),
        auth.participant.id,
      ]);
    }
    if (giftReady !== undefined) {
      await executeSql('UPDATE participants SET gift_ready = ? WHERE id = ?', [
        giftReady ? 1 : 0,
        auth.participant.id,
      ]);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('PATCH /api/games/:code/me error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Remove participant during registration (Organizer only)
app.delete('/api/games/:code/participants/:participantId', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const auth = await resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the organizer can remove participants.' });
      return;
    }
    if (game.status !== 'registration') {
      res.status(400).json({ error: 'Cannot remove participants after assignments have been made.' });
      return;
    }

    const pid = Number(req.params.participantId);
    await executeSql('DELETE FROM participants WHERE id = ? AND game_id = ?', [pid, game.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE participant error:', err);
    res.status(500).json({ error: 'Failed to remove participant.' });
  }
});

// Assign Someone: Run Secret Santa derangement & email all participants
app.post('/api/games/:code/assign', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = await resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the game organizer can initiate Secret Santa assignments.' });
      return;
    }

    if (game.status !== 'registration') {
      res.status(400).json({ error: 'Secret Santa pairs have already been assigned for this game.' });
      return;
    }

    const participants = await queryAll<ParticipantRow>(
      'SELECT * FROM participants WHERE game_id = ? ORDER BY id ASC',
      [game.id]
    );

    if (participants.length < 2) {
      res.status(400).json({
        error: 'At least 2 participants must join before Secret Santa assignments can be made.',
      });
      return;
    }

    const pairs = generateDerangement(participants.map((p) => Number(p.id)));

    const batchStatements = [
      ...Array.from(pairs.entries()).map(([santaId, gifteeId]) => ({
        sql: 'INSERT INTO assignments (game_id, santa_id, giftee_id) VALUES (?, ?, ?)',
        args: [game.id, santaId, gifteeId],
      })),
      {
        sql: "UPDATE games SET status = 'assigned', assigned_at = datetime('now') WHERE id = ?",
        args: [game.id],
      },
    ];
    await executeBatch(batchStatements);

    const baseUrl = getBaseUrlForRequest(req);

    await Promise.all(
      participants.map((santa) => {
        const gifteeId = pairs.get(Number(santa.id))!;
        const giftee = participants.find((p) => Number(p.id) === gifteeId)!;
        const magicUrl = `${baseUrl}/game/${game.code}?token=${santa.access_token}`;

        return sendAndLogEmail({
          gameId: game.id,
          gameCode: game.code,
          recipientEmail: santa.email,
          recipientName: santa.name,
          emailType: 'ASSIGNMENT_READY',
          subject: `[${game.code}] Shh! Your Secret Santa assignment for "${game.name}"`,
          heading: `Your Secret Assignment is Ready!`,
          preheader: `Open to see who you are gifting and sending daily mystery tasks to.`,
          bodyParagraphs: [
            `Ho ho ho, ${santa.name}! The Secret Santa draw is complete and all ${participants.length} players in "${game.name}" have been secretly paired.`,
            `Your identity remains completely confidential. Nobody knows you have them — and your own Secret Santa is already watching over you!`,
            giftee.gift_hint
              ? `Their Gift Hints / Wishlist: "${giftee.gift_hint}"`
              : `Tip: Start sending them fun daily tasks and clues anonymously through your dashboard!`,
          ],
          highlightBox: {
            label: 'YOU ARE THE SECRET SANTA FOR',
            value: giftee.name,
            subtext: `Budget: ${formatBudget(game)} · Gift Exchange: ${game.exchange_date}`,
          },
          ctaLabel: 'Send Their First Daily Task',
          ctaUrl: magicUrl,
          senderLabel: 'Kris Kringle',
        });
      })
    );

    res.json({ ok: true, assignedCount: participants.length });
  } catch (err) {
    console.error('POST /api/games/:code/assign error:', err);
    res.status(500).json({ error: 'Failed to assign Secret Santa pairs.' });
  }
});

// Submit a daily task / clue to assigned Mortal (automatically sends anonymous email!)
app.post('/api/games/:code/tasks', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = await resolveAuth(req, game);
    if (!auth.participant) {
      res.status(401).json({ error: 'Please sign in as a participant to send tasks.' });
      return;
    }

    if (game.status === 'registration') {
      res.status(400).json({ error: 'Wait until the organizer completes Secret Santa assignments first.' });
      return;
    }
    if (game.status === 'revealed') {
      res.status(400).json({ error: 'This game has already been revealed!' });
      return;
    }

    const assignment = await queryOne<{ giftee_id: number }>(
      'SELECT giftee_id FROM assignments WHERE game_id = ? AND santa_id = ?',
      [game.id, auth.participant.id]
    );

    if (!assignment) {
      res.status(400).json({ error: 'No assignment found for your account.' });
      return;
    }

    const giftee = (await queryOne<ParticipantRow>('SELECT * FROM participants WHERE id = ?', [
      assignment.giftee_id,
    ]))!;

    const { title, message, clueHint = '' } = req.body || {};
    if (!title?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Please provide both a task title and a personalized message.' });
      return;
    }

    const countRow = await queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM tasks WHERE game_id = ? AND santa_id = ?',
      [game.id, auth.participant.id]
    );
    const dayNumber = Number(countRow?.c ?? 0) + 1;

    const result = await executeSql(
      `INSERT INTO tasks (game_id, santa_id, giftee_id, day_number, title, message, clue_hint)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        game.id,
        auth.participant.id,
        giftee.id,
        dayNumber,
        title.trim(),
        message.trim(),
        String(clueHint || '').trim(),
      ]
    );

    const taskId = result.lastInsertRowid;
    const baseUrl = getBaseUrlForRequest(req);
    const gifteeMagicUrl = `${baseUrl}/game/${game.code}?token=${giftee.access_token}&tab=mystery`;

    const emailResult = await sendAndLogEmail(
      {
        gameId: game.id,
        gameCode: game.code,
        recipientEmail: giftee.email,
        recipientName: giftee.name,
        emailType: 'DAILY_TASK',
        subject: `[${game.code}] Day ${dayNumber} Mystery Task from your Secret Santa!`,
        heading: `Day ${dayNumber}: ${title.trim()}`,
        preheader: `Your Secret Santa sent you a new daily challenge and clue.`,
        bodyParagraphs: [
          `Dear ${giftee.name},`,
          message.trim(),
          ...(clueHint?.trim() ? [`Mystery Clue: "${clueHint.trim()}"`] : []),
          `Sign in to your Kris Kringle dashboard to mark this task complete or leave an anonymous reply for your Secret Santa!`,
        ],
        highlightBox: {
          label: `DAY ${dayNumber} CHALLENGE`,
          value: title.trim(),
          subtext: `Gift exchange & reveal on ${game.exchange_date}`,
        },
        ctaLabel: 'Open My Mystery Inbox',
        ctaUrl: gifteeMagicUrl,
        senderLabel: 'your secret santa',
      },
      { awaitDelivery: true }
    );

    res.status(201).json({
      ok: true,
      taskId,
      dayNumber,
      deliveryStatus: emailResult.delivery_status,
      deliveryError: emailResult.deliveryError,
      gifteeEmail: giftee.email,
    });
  } catch (err) {
    console.error('POST /api/games/:code/tasks error:', err);
    res.status(500).json({ error: 'Failed to send daily task.' });
  }
});

// Mortal marks a received task as completed and optionally replies anonymously
app.post('/api/games/:code/tasks/:taskId/complete', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = await resolveAuth(req, game);
    if (!auth.participant) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const taskId = Number(req.params.taskId);
    const task = await queryOne<TaskRow>(
      'SELECT * FROM tasks WHERE id = ? AND game_id = ? AND giftee_id = ?',
      [taskId, game.id, auth.participant.id]
    );

    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const { completed = true, reply } = req.body || {};
    const replyVal = reply !== undefined ? String(reply).trim() : null;
    await executeSql(
      `UPDATE tasks
       SET completed = ?,
           completed_at = CASE WHEN ? = 1 THEN COALESCE(completed_at, datetime('now')) ELSE NULL END,
           giftee_reply = COALESCE(?, giftee_reply),
           replied_at = CASE WHEN ? IS NOT NULL AND ? != '' THEN datetime('now') ELSE replied_at END
       WHERE id = ?`,
      [completed ? 1 : 0, completed ? 1 : 0, replyVal, replyVal, replyVal, task.id]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error('POST complete task error:', err);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

// Organizer sends reminder emails to participants who haven't sent a task today
app.post('/api/games/:code/reminders', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = await resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the organizer can send daily reminders.' });
      return;
    }

    if (game.status !== 'assigned' && game.status !== 'exchange') {
      res.status(400).json({ error: 'Reminders are available after Secret Santa assignments are made.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const [participants, todayCounts, assignments] = await Promise.all([
      queryAll<ParticipantRow>('SELECT * FROM participants WHERE game_id = ?', [game.id]),
      queryAll<{ santa_id: number; c: number }>(
        'SELECT santa_id, COUNT(*) as c FROM tasks WHERE game_id = ? AND date(created_at) = ? GROUP BY santa_id',
        [game.id, today]
      ),
      queryAll<{ santa_id: number; giftee_id: number }>(
        'SELECT santa_id, giftee_id FROM assignments WHERE game_id = ?',
        [game.id]
      ),
    ]);

    const sentTodaySet = new Set(todayCounts.filter((r) => Number(r.c) > 0).map((r) => Number(r.santa_id)));
    const assignMap = new Map(assignments.map((a) => [Number(a.santa_id), Number(a.giftee_id)]));
    const baseUrl = getBaseUrlForRequest(req);
    const toRemind = participants.filter((p) => !sentTodaySet.has(Number(p.id)));
    await Promise.all(
      toRemind.map((p) => {
        const gifteeId = assignMap.get(Number(p.id));
        const giftee = gifteeId ? participants.find((x) => Number(x.id) === gifteeId) : undefined;

        return sendAndLogEmail({
          gameId: game.id,
          gameCode: game.code,
          recipientEmail: p.email,
          recipientName: p.name,
          emailType: 'TASK_REMINDER',
          subject: giftee
            ? `[${game.code}] Reminder: Assign today's task to ${giftee.name}!`
            : `[${game.code}] Secret Santa Reminder: Assign today's task!`,
          heading: giftee
            ? `Time to assign today's task to ${giftee.name}`
            : `Your Secret Giftee is waiting for a task!`,
          preheader: `Click Assign Task to open your dashboard and send an anonymous task.`,
          bodyParagraphs: [
            `Hi ${p.name}, a quick reminder that you haven't assigned today's mystery task yet in "${game.name}".`,
            giftee
              ? `Click "Assign Task" below to go to your dashboard and send a task or clue to ${giftee.name} anonymously.`
              : `Hop onto your dashboard and send a quick fun challenge!`,
            `Final gift exchange is on ${game.exchange_date} (Budget: ${formatBudget(game)}).`,
          ],
          highlightBox: giftee
            ? {
                label: 'ASSIGN TODAY’S TASK TO',
                value: giftee.name,
                subtext: giftee.gift_hint ? `Wishlist hint: ${giftee.gift_hint}` : undefined,
              }
            : undefined,
          ctaLabel: 'Assign Task',
          ctaUrl: `${baseUrl}/game/${game.code}?token=${p.access_token}&tab=mission`,
          senderLabel: 'Kris Kringle',
        });
      })
    );
    const remindedCount = toRemind.length;

    res.json({ ok: true, remindedCount });
  } catch (err) {
    console.error('POST /api/games/:code/reminders error:', err);
    res.status(500).json({ error: 'Failed to send reminders.' });
  }
});

// Open Final Gift Exchange & Guessing phase
async function openExchangePhase(game: GameRow, overrideBaseUrl?: string) {
  await executeSql("UPDATE games SET status = 'exchange', exchange_opened_at = datetime('now') WHERE id = ?", [
    game.id,
  ]);
  const participants = await queryAll<ParticipantRow>('SELECT * FROM participants WHERE game_id = ?', [
    game.id,
  ]);
  const baseUrl = overrideBaseUrl || lastObservedBaseUrl || getAppBaseUrl();

  await Promise.all(
    participants.map((p) =>
      sendAndLogEmail({
        gameId: game.id,
        gameCode: game.code,
        recipientEmail: p.email,
        recipientName: p.name,
        emailType: 'EXCHANGE_PHASE_OPEN',
        subject: `[${game.code}] Gift Exchange Day! Time to guess your Secret Santa`,
        heading: `The Final Gift Exchange has begun!`,
        preheader: `Review your clues and lock in your Secret Santa guess for "${game.name}".`,
        bodyParagraphs: [
          `Happy Gift Exchange, ${p.name}! "${game.name}" has entered its Final Gift Exchange & Guessing round.`,
          `Review all the daily tasks and clues you received, prepare or open your gift (${formatBudget(game)}), and submit your guess for who your Secret Santa is before the Grand Reveal!`,
        ],
        ctaLabel: 'Review Clues & Guess My Santa',
        ctaUrl: `${baseUrl}/game/${game.code}?token=${p.access_token}`,
        senderLabel: 'Kris Kringle',
      })
    )
  );
}

app.post('/api/games/:code/open-exchange', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const auth = await resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the organizer can open the gift exchange phase.' });
      return;
    }
    if (game.status !== 'assigned') {
      res.status(400).json({ error: 'Game must be in the assigned phase first.' });
      return;
    }
    await openExchangePhase(game, getBaseUrlForRequest(req));
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/games/:code/open-exchange error:', err);
    res.status(500).json({ error: 'Failed to open gift exchange phase.' });
  }
});

// Submit guess for who my Secret Santa is
app.post('/api/games/:code/guess', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const auth = await resolveAuth(req, game);
    if (!auth.participant) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    if (game.status === 'registration' || game.status === 'revealed') {
      res.status(400).json({ error: 'Guessing is only open before the final reveal.' });
      return;
    }

    const { guessedSantaId, giftOpened } = req.body || {};
    if (!guessedSantaId || Number(guessedSantaId) === Number(auth.participant.id)) {
      res.status(400).json({ error: 'Please choose another participant as your Secret Santa guess.' });
      return;
    }

    const target = await queryOne<{ id: number }>(
      'SELECT id FROM participants WHERE id = ? AND game_id = ?',
      [Number(guessedSantaId), game.id]
    );
    if (!target) {
      res.status(404).json({ error: 'Selected participant not found in this game.' });
      return;
    }

    await executeSql(
      `UPDATE participants
       SET guessed_santa_id = ?, gift_opened = COALESCE(?, gift_opened)
       WHERE id = ?`,
      [
        Number(guessedSantaId),
        giftOpened !== undefined ? (giftOpened ? 1 : 0) : null,
        auth.participant.id,
      ]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/games/:code/guess error:', err);
    res.status(500).json({ error: 'Failed to save guess.' });
  }
});

// Reveal All Identities (Organizer only)
app.post('/api/games/:code/reveal', async (req, res) => {
  try {
    const game = await getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const auth = await resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the organizer can trigger the Grand Reveal.' });
      return;
    }
    if (game.status === 'registration') {
      res.status(400).json({ error: 'Assign Secret Santas before revealing identities.' });
      return;
    }
    if (game.status === 'revealed') {
      res.json({ ok: true, alreadyRevealed: true });
      return;
    }

    await executeSql("UPDATE games SET status = 'revealed', revealed_at = datetime('now') WHERE id = ?", [
      game.id,
    ]);

    const [participants, assignments] = await Promise.all([
      queryAll<ParticipantRow>('SELECT * FROM participants WHERE game_id = ?', [game.id]),
      queryAll<{ santa_id: number; giftee_id: number }>(
        'SELECT santa_id, giftee_id FROM assignments WHERE game_id = ?',
        [game.id]
      ),
    ]);
    const baseUrl = getBaseUrlForRequest(req);

    await Promise.all(
      participants.map((p) => {
        const incoming = assignments.find((a) => Number(a.giftee_id) === Number(p.id));
        const santa = incoming ? participants.find((x) => Number(x.id) === Number(incoming.santa_id)) : undefined;
        const guessed = p.guessed_santa_id
          ? participants.find((x) => Number(x.id) === Number(p.guessed_santa_id))
          : undefined;
        const wasRight = santa && Number(p.guessed_santa_id) === Number(santa.id);

        return sendAndLogEmail({
          gameId: game.id,
          gameCode: game.code,
          recipientEmail: p.email,
          recipientName: p.name,
          emailType: 'IDENTITY_REVEAL',
          subject: `[${game.code}] Grand Reveal! Your Secret Santa in "${game.name}" was...`,
          heading: `The Mystery is Unsealed!`,
          preheader: santa ? `${santa.name} was your Secret Santa!` : `See all pairings for ${game.name}.`,
          bodyParagraphs: [
            `The wrapping paper is off, ${p.name}! The "${game.name}" Kris Kringle exchange has officially reached its Grand Reveal.`,
            guessed
              ? wasRight
                ? `Bravo! You guessed ${guessed.name} and you nailed it!`
                : `You guessed ${guessed.name} — close, but surprise!`
              : `Here is who was behind all your mystery tasks and holiday cheer:`,
          ],
          highlightBox: santa
            ? {
                label: 'YOUR SECRET SANTA WAS',
                value: santa.name,
                subtext: `${santa.email}`,
              }
            : undefined,
          ctaLabel: 'View Full Group Reveal Board',
          ctaUrl: `${baseUrl}/game/${game.code}?token=${p.access_token}`,
          senderLabel: santa ? santa.name : 'Kris Kringle',
        });
      })
    );

    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/games/:code/reveal error:', err);
    res.status(500).json({ error: 'Failed to reveal identities.' });
  }
});

function getAuthorizedMailEmails(req: Request): string[] {
  const emailSet = new Set<string>();
  const user = readUserSession(req);
  if (user?.email) {
    emailSet.add(user.email.trim().toLowerCase());
  }
  const sessions = readSessionMap(req);
  for (const entry of Object.values(sessions)) {
    if (entry?.email) {
      emailSet.add(entry.email.trim().toLowerCase());
    }
  }
  return Array.from(emailSet);
}

// Lightweight unread count for navbar badge without downloading full email HTML bodies
app.get('/api/emails/unread-count', async (req, res) => {
  try {
    const allowedEmails = getAuthorizedMailEmails(req);
    if (allowedEmails.length === 0) {
      res.json({ unreadCount: 0 });
      return;
    }

    const placeholders = allowedEmails.map(() => '?').join(', ');
    const row = await queryOne<{ c: number }>(
      `SELECT COUNT(*) as c FROM emails WHERE is_read = 0 AND LOWER(recipient_email) IN (${placeholders})`,
      allowedEmails
    );
    res.json({ unreadCount: Number(row?.c ?? 0) });
  } catch (err) {
    console.error('GET /api/emails/unread-count error:', err);
    res.status(500).json({ error: 'Failed to load unread count.' });
  }
});

// Kris Kringle Mailroom (Email Preview Outbox/Inbox) - scoped strictly to signed-in user
app.get('/api/emails', async (req, res) => {
  try {
    const allowedEmails = getAuthorizedMailEmails(req);
    if (allowedEmails.length === 0) {
      res.json({
        smtpConfigured: isSmtpConfigured(),
        emailTransport: getEmailTransportName(),
        emails: [],
      });
      return;
    }

    const emailFilter = ((req.query.email as string) || '').trim().toLowerCase();
    const gameCodeFilter = ((req.query.gameCode as string) || '').trim().toUpperCase();

    const placeholders = allowedEmails.map(() => '?').join(', ');
    let query = `SELECT * FROM emails WHERE LOWER(recipient_email) IN (${placeholders})`;
    const params: Array<string | number> = [...allowedEmails];

    if (emailFilter) {
      query += ' AND LOWER(recipient_email) = ?';
      params.push(emailFilter);
    }
    if (gameCodeFilter) {
      query += ' AND UPPER(game_code) = ?';
      params.push(gameCodeFilter);
    }

    query += ' ORDER BY id DESC LIMIT 80';

    const rows = await queryAll<EmailRow>(query, params);
    res.json({
      smtpConfigured: isSmtpConfigured(),
      emailTransport: getEmailTransportName(),
      emails: rows.map((r) => ({
        id: Number(r.id),
        gameCode: r.game_code,
        recipientEmail: r.recipient_email,
        recipientName: r.recipient_name,
        emailType: r.email_type,
        subject: r.subject,
        bodyText: r.body_text,
        bodyHtml: r.body_html,
        senderLabel: r.sender_label,
        deliveryStatus: r.delivery_status,
        deliveryError: r.delivery_error || '',
        isRead: Boolean(r.is_read),
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    console.error('GET /api/emails error:', err);
    res.status(500).json({ error: 'Failed to load emails.' });
  }
});

app.post('/api/emails/:id/read', async (req, res) => {
  try {
    const allowedEmails = getAuthorizedMailEmails(req);
    if (allowedEmails.length === 0) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const placeholders = allowedEmails.map(() => '?').join(', ');
    await executeSql(
      `UPDATE emails SET is_read = 1 WHERE id = ? AND LOWER(recipient_email) IN (${placeholders})`,
      [Number(req.params.id), ...allowedEmails]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/emails/:id/read error:', err);
    res.status(500).json({ error: 'Failed to mark email read.' });
  }
});

// Production static serving (if dist/ exists)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      maxAge: '1y',
      immutable: true,
    })
  );
  app.use(
    express.static(distDir, {
      maxAge: '1h',
      index: false,
    })
  );
  app.get('/{*splat}', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

async function runScheduledJobs() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const dueGames = await queryAll<GameRow>(
      "SELECT * FROM games WHERE status = 'assigned' AND exchange_date <= ?",
      [today]
    );
    for (const g of dueGames) {
      await openExchangePhase(g);
    }
    await runMorningTaskReminders({
      baseUrl: lastObservedBaseUrl || getAppBaseUrl(),
    });
  } catch (err) {
    console.error('[scheduler] error:', err);
  }
}

async function startServer() {
  await initDb();
  void runScheduledJobs();

  // Scheduled check every 60 seconds: exchange opening & daily morning task reminders
  setInterval(() => {
    void runScheduledJobs();
  }, 60_000);

  app.listen(PORT, () => {
    console.log(
      `Kris Kringle server running on http://localhost:${PORT} (DB: ${
        isTursoConfigured() ? 'Turso Cloud' : 'Local SQLite'
      })`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
