import express, { Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';

if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}
import {
  db,
  GameRow,
  ParticipantRow,
  TaskRow,
  EmailRow,
  generateGameCode,
  generateToken,
  generatePin,
  normalizeEmail,
} from './db.ts';
import { generateDerangement } from './secretSanta.ts';
import { sendAndLogEmail, isSmtpConfigured, getAppBaseUrl, formatBudget } from './emailService.ts';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const SESSION_SECRET = process.env.SESSION_SECRET || 'kris-kringle-secret-santa-2026-dev-key';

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

function writeSessionMap(res: Response, map: SessionMap, activeEmail?: string) {
  res.cookie('kk_sessions', JSON.stringify(map), {
    httpOnly: true,
    signed: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 60, // 60 days
  });
  if (activeEmail) {
    res.cookie('kk_email', activeEmail, {
      httpOnly: true,
      signed: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 60,
    });
  }
}

function getGameByCode(code: string): GameRow | undefined {
  return db
    .prepare('SELECT * FROM games WHERE UPPER(code) = UPPER(?)')
    .get(code.trim()) as unknown as GameRow | undefined;
}

function resolveAuth(req: Request, game: GameRow): {
  participant: ParticipantRow | null;
  isOrganizer: boolean;
} {
  const tokenFromHeader = (req.headers['x-access-token'] as string | undefined) || '';
  const tokenFromQuery = (req.query.token as string | undefined) || '';
  const explicitToken = tokenFromHeader || tokenFromQuery;

  if (explicitToken) {
    if (explicitToken === game.organizer_token) {
      const orgParticipant = db
        .prepare('SELECT * FROM participants WHERE game_id = ? AND is_organizer = 1')
        .get(game.id) as unknown as ParticipantRow | undefined;
      return { participant: orgParticipant ?? null, isOrganizer: true };
    }
    const p = db
      .prepare('SELECT * FROM participants WHERE game_id = ? AND access_token = ?')
      .get(game.id, explicitToken) as unknown as ParticipantRow | undefined;
    if (p) {
      return { participant: p, isOrganizer: Boolean(p.is_organizer) };
    }
  }

  const sessions = readSessionMap(req);
  const entry = sessions[game.code];
  if (entry) {
    if (entry.accessToken) {
      const p = db
        .prepare('SELECT * FROM participants WHERE game_id = ? AND access_token = ?')
        .get(game.id, entry.accessToken) as unknown as ParticipantRow | undefined;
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

  return { participant: null, isOrganizer: false };
}

function sanitizeGamePublic(game: GameRow) {
  return {
    id: game.id,
    code: game.code,
    name: game.name,
    description: game.description,
    currency: game.currency,
    budgetMin: game.budget_min,
    budgetMax: game.budget_max,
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
    now: new Date().toISOString(),
  });
});

app.get('/api/stats', (_req, res) => {
  const gamesCount = (db.prepare('SELECT COUNT(*) as c FROM games').get() as { c: number }).c;
  const tasksCount = (db.prepare('SELECT COUNT(*) as c FROM tasks').get() as { c: number }).c;
  const emailsCount = (db.prepare('SELECT COUNT(*) as c FROM emails').get() as { c: number }).c;
  res.json({ gamesCount, tasksCount, emailsCount, smtpConfigured: isSmtpConfigured() });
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
    while (getGameByCode(code)) {
      code = generateGameCode();
    }

    const organizerToken = generateToken();
    const insertGame = db.prepare(`
      INSERT INTO games (
        code, name, description, currency, budget_min, budget_max,
        start_date, exchange_date, organizer_name, organizer_email,
        organizer_participates, organizer_token, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'registration')
    `);

    const gameResult = insertGame.run(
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
      organizerToken
    );

    const gameId = Number(gameResult.lastInsertRowid);
    const game = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId) as unknown as GameRow;

    let accessToken = organizerToken;
    let accessPin = generatePin();
    let participantId: number | undefined;

    if (creatorParticipates) {
      accessToken = generateToken();
      const pRes = db
        .prepare(`
          INSERT INTO participants (
            game_id, name, email, gift_hint, is_organizer, access_token, access_pin
          ) VALUES (?, ?, ?, ?, 1, ?, ?)
        `)
        .run(gameId, creatorName.trim(), emailClean, String(creatorGiftHint || '').trim(), accessToken, accessPin);
      participantId = Number(pRes.lastInsertRowid);
    }

    const sessions = readSessionMap(req);
    sessions[code] = {
      participantId,
      accessToken: creatorParticipates ? accessToken : undefined,
      organizerToken,
      email: emailClean,
    };
    writeSessionMap(res, sessions, emailClean);

    const baseUrl = getAppBaseUrl();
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
app.get('/api/games/:code', (req, res) => {
  const game = getGameByCode(req.params.code);
  if (!game) {
    res.status(404).json({ error: 'Game code not found. Double check the invitation code!' });
    return;
  }

  const participants = db
    .prepare('SELECT id, name, is_organizer, joined_at FROM participants WHERE game_id = ? ORDER BY id ASC')
    .all(game.id) as unknown as Array<{ id: number; name: string; is_organizer: number; joined_at: string }>;

  const auth = resolveAuth(req, game);

  res.json({
    game: sanitizeGamePublic(game),
    participantCount: participants.length,
    participants: participants.map((p) => ({
      id: p.id,
      name: p.name,
      isOrganizer: Boolean(p.is_organizer),
      joinedAt: p.joined_at,
    })),
    isAuthenticated: Boolean(auth.participant || auth.isOrganizer),
    isOrganizer: auth.isOrganizer,
  });
});

// Join an existing game via link or code
app.post('/api/games/:code/join', async (req, res) => {
  try {
    const game = getGameByCode(req.params.code);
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

    const existing = db
      .prepare('SELECT * FROM participants WHERE game_id = ? AND email = ?')
      .get(game.id, emailClean) as unknown as ParticipantRow | undefined;

    if (existing) {
      res.status(409).json({
        error: 'This email is already registered in this group! Use Sign In with your email and PIN.',
      });
      return;
    }

    const accessToken = generateToken();
    const accessPin = generatePin();
    const isOrg = emailClean === game.organizer_email ? 1 : 0;

    const result = db
      .prepare(`
        INSERT INTO participants (
          game_id, name, email, gift_hint, is_organizer, access_token, access_pin
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(game.id, name.trim(), emailClean, String(giftHint || '').trim(), isOrg, accessToken, accessPin);

    const participantId = Number(result.lastInsertRowid);

    const sessions = readSessionMap(req);
    sessions[game.code] = {
      participantId,
      accessToken,
      organizerToken: isOrg ? game.organizer_token : undefined,
      email: emailClean,
    };
    writeSessionMap(res, sessions, emailClean);

    const baseUrl = getAppBaseUrl();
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
  const { gameCode, email, pin, token, sendPinEmail } = req.body || {};
  if (!gameCode?.trim()) {
    res.status(400).json({ error: 'Game code is required.' });
    return;
  }

  const game = getGameByCode(gameCode);
  if (!game) {
    res.status(404).json({ error: 'Game code not found.' });
    return;
  }

  if (token) {
    if (token === game.organizer_token) {
      const p = db
        .prepare('SELECT * FROM participants WHERE game_id = ? AND is_organizer = 1')
        .get(game.id) as unknown as ParticipantRow | undefined;
      const sessions = readSessionMap(req);
      sessions[game.code] = {
        participantId: p?.id,
        accessToken: p?.access_token,
        organizerToken: game.organizer_token,
        email: game.organizer_email,
      };
      writeSessionMap(res, sessions, game.organizer_email);
      res.json({ ok: true, gameCode: game.code });
      return;
    }

    const p = db
      .prepare('SELECT * FROM participants WHERE game_id = ? AND access_token = ?')
      .get(game.id, token) as unknown as ParticipantRow | undefined;

    if (!p) {
      res.status(401).json({ error: 'Invalid or expired access link.' });
      return;
    }
    const sessions = readSessionMap(req);
    sessions[game.code] = {
      participantId: p.id,
      accessToken: p.access_token,
      organizerToken: p.is_organizer ? game.organizer_token : undefined,
      email: p.email,
    };
    writeSessionMap(res, sessions, p.email);
    res.json({ ok: true, gameCode: game.code });
    return;
  }

  if (!email?.trim()) {
    res.status(400).json({ error: 'Email address is required.' });
    return;
  }
  const emailClean = normalizeEmail(email);

  const participant = db
    .prepare('SELECT * FROM participants WHERE game_id = ? AND email = ?')
    .get(game.id, emailClean) as unknown as ParticipantRow | undefined;

  if (!participant && emailClean !== game.organizer_email) {
    res.status(404).json({ error: 'No participant with that email was found in this game.' });
    return;
  }

  if (sendPinEmail) {
    const baseUrl = getAppBaseUrl();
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
    participantId: participant?.id,
    accessToken: participant?.access_token,
    organizerToken:
      participant?.is_organizer || emailClean === game.organizer_email ? game.organizer_token : undefined,
    email: emailClean,
  };
  writeSessionMap(res, sessions, emailClean);

  res.json({ ok: true, gameCode: game.code });
});

// List active games for the currently signed-in browser session
app.get('/api/my-games', (req, res) => {
  const sessions = readSessionMap(req);
  const activeEmail = (req.signedCookies?.kk_email as string | undefined) || '';
  const codes = Object.keys(sessions);

  const result: Array<{
    code: string;
    name: string;
    status: string;
    exchangeDate: string;
    budget: string;
    role: string;
  }> = [];

  for (const code of codes) {
    const game = getGameByCode(code);
    if (!game) continue;
    const entry = sessions[code];
    result.push({
      code: game.code,
      name: game.name,
      status: game.status,
      exchangeDate: game.exchange_date,
      budget: formatBudget(game),
      role: entry.organizerToken === game.organizer_token ? 'Organizer & Player' : 'Participant',
    });
  }

  res.json({ activeEmail, games: result });
});

// Confidential Participant & Organizer Dashboard
app.get('/api/games/:code/dashboard', (req, res) => {
  const game = getGameByCode(req.params.code);
  if (!game) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }

  const auth = resolveAuth(req, game);
  if (!auth.participant && !auth.isOrganizer) {
    res.status(401).json({ error: 'Please sign in with your email and PIN or magic link to view this game.' });
    return;
  }

  // If token arrived in query, persist it in session cookie cleanly
  if (req.query.token) {
    const sessions = readSessionMap(req);
    sessions[game.code] = {
      participantId: auth.participant?.id,
      accessToken: auth.participant?.access_token,
      organizerToken: auth.isOrganizer ? game.organizer_token : undefined,
      email: auth.participant?.email || game.organizer_email,
    };
    writeSessionMap(res, sessions, auth.participant?.email || game.organizer_email);
  }

  const allParticipants = db
    .prepare('SELECT * FROM participants WHERE game_id = ? ORDER BY id ASC')
    .all(game.id) as unknown as ParticipantRow[];

  const today = new Date().toISOString().slice(0, 10);

  // Confidential: Only expose myGiftee if assigned and user is a participant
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

  if (auth.participant && game.status !== 'registration') {
    const assignment = db
      .prepare('SELECT giftee_id FROM assignments WHERE game_id = ? AND santa_id = ?')
      .get(game.id, auth.participant.id) as { giftee_id: number } | undefined;

    if (assignment) {
      const g = allParticipants.find((p) => p.id === assignment.giftee_id);
      if (g) {
        myGiftee = {
          id: g.id,
          name: g.name,
          email: g.email,
          giftHint: g.gift_hint,
        };
      }
    }

    const rawSent = db
      .prepare('SELECT * FROM tasks WHERE game_id = ? AND santa_id = ? ORDER BY day_number DESC, id DESC')
      .all(game.id, auth.participant.id) as unknown as TaskRow[];
    sentTasks = rawSent.map((t) => ({
      id: t.id,
      game_id: t.game_id,
      day_number: t.day_number,
      title: t.title,
      message: t.message,
      clue_hint: t.clue_hint,
      completed: t.completed,
      completed_at: t.completed_at,
      giftee_reply: t.giftee_reply,
      replied_at: t.replied_at,
      created_at: t.created_at,
    }));

    const rawReceived = db
      .prepare('SELECT * FROM tasks WHERE game_id = ? AND giftee_id = ? ORDER BY day_number DESC, id DESC')
      .all(game.id, auth.participant.id) as unknown as TaskRow[];

    receivedTasks = rawReceived.map((t) => {
      const item: (typeof receivedTasks)[number] = {
        id: t.id,
        dayNumber: t.day_number,
        title: t.title,
        message: t.message,
        clueHint: t.clue_hint,
        completed: Boolean(t.completed),
        completedAt: t.completed_at,
        gifteeReply: t.giftee_reply,
        repliedAt: t.replied_at,
        createdAt: t.created_at,
      };
      // ONLY expose Secret Santa's identity after reveal!
      if (game.status === 'revealed') {
        const sender = allParticipants.find((p) => p.id === t.santa_id);
        item.senderName = sender?.name;
      }
      return item;
    });
  }

  // Organizer progress summary (without leaking pairings!)
  const organizerStats = auth.isOrganizer
    ? allParticipants.map((p) => {
        const sentCount = (
          db.prepare('SELECT COUNT(*) as c FROM tasks WHERE game_id = ? AND santa_id = ?').get(game.id, p.id) as {
            c: number;
          }
        ).c;
        const sentToday = (
          db
            .prepare(
              "SELECT COUNT(*) as c FROM tasks WHERE game_id = ? AND santa_id = ? AND date(created_at) = ?"
            )
            .get(game.id, p.id, today) as { c: number }
        ).c;
        return {
          id: p.id,
          name: p.name,
          email: p.email,
          isOrganizer: Boolean(p.is_organizer),
          tasksSentCount: sentCount,
          hasTaskToday: sentToday > 0,
          hasGuessed: p.guessed_santa_id !== null,
          giftReady: Boolean(p.gift_ready),
          accessPin: game.status === 'registration' ? p.access_pin : undefined,
        };
      })
    : null;

  // Reveal payload ONLY when game.status === 'revealed'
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
    const allAssignments = db
      .prepare('SELECT * FROM assignments WHERE game_id = ?')
      .all(game.id) as unknown as Array<{ santa_id: number; giftee_id: number }>;

    let mySanta: { id: number; name: string; email: string } | null = null;
    let guessedCorrectly: boolean | null = null;

    if (auth.participant) {
      const incoming = allAssignments.find((a) => a.giftee_id === auth.participant!.id);
      if (incoming) {
        const s = allParticipants.find((p) => p.id === incoming.santa_id);
        if (s) {
          mySanta = { id: s.id, name: s.name, email: s.email };
          guessedCorrectly = auth.participant.guessed_santa_id === s.id;
        }
      }
    }

    const pairings = allAssignments.map((a) => {
      const santa = allParticipants.find((p) => p.id === a.santa_id)!;
      const giftee = allParticipants.find((p) => p.id === a.giftee_id)!;
      const guessed = giftee.guessed_santa_id
        ? allParticipants.find((p) => p.id === giftee.guessed_santa_id)?.name || null
        : null;
      return {
        santaId: santa.id,
        santaName: santa.name,
        gifteeId: giftee.id,
        gifteeName: giftee.name,
        gifteeGuessedName: guessed,
        correctGuess: giftee.guessed_santa_id === santa.id,
      };
    });

    reveal = { mySanta, guessedCorrectly, pairings };
  }

  const baseUrl = getAppBaseUrl();

  res.json({
    game: sanitizeGamePublic(game),
    inviteUrl: `${baseUrl}/join/${game.code}`,
    isOrganizer: auth.isOrganizer,
    me: auth.participant
      ? {
          id: auth.participant.id,
          name: auth.participant.name,
          email: auth.participant.email,
          giftHint: auth.participant.gift_hint,
          isOrganizer: Boolean(auth.participant.is_organizer),
          guessedSantaId: auth.participant.guessed_santa_id,
          giftReady: Boolean(auth.participant.gift_ready),
          giftOpened: Boolean(auth.participant.gift_opened),
          accessPin: auth.participant.access_pin,
        }
      : null,
    participants: allParticipants.map((p) => ({
      id: p.id,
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
});

// Update game configuration (Organizer only)
app.patch('/api/games/:code/config', (req, res) => {
  const game = getGameByCode(req.params.code);
  if (!game) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }

  const auth = resolveAuth(req, game);
  if (!auth.isOrganizer) {
    res.status(403).json({ error: 'Only the game organizer can update configuration.' });
    return;
  }

  const { name, description, currency, budgetMin, budgetMax, startDate, exchangeDate } = req.body || {};
  const minB = budgetMin !== undefined ? Math.max(0, Number(budgetMin)) : game.budget_min;
  const maxB = budgetMax !== undefined ? Math.max(minB, Number(budgetMax)) : game.budget_max;

  db.prepare(`
    UPDATE games
    SET name = ?, description = ?, currency = ?, budget_min = ?, budget_max = ?, start_date = ?, exchange_date = ?
    WHERE id = ?
  `).run(
    name?.trim() || game.name,
    description !== undefined ? String(description).trim() : game.description,
    currency ? String(currency).slice(0, 4) : game.currency,
    minB,
    maxB,
    startDate || game.start_date,
    exchangeDate || game.exchange_date,
    game.id
  );

  const updated = db.prepare('SELECT * FROM games WHERE id = ?').get(game.id) as unknown as GameRow;
  res.json({ game: sanitizeGamePublic(updated) });
});

// Update my own gift hint / wishlist
app.patch('/api/games/:code/me', (req, res) => {
  const game = getGameByCode(req.params.code);
  if (!game) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }

  const auth = resolveAuth(req, game);
  if (!auth.participant) {
    res.status(401).json({ error: 'Not authenticated as a participant.' });
    return;
  }

  const { giftHint, giftReady } = req.body || {};
  if (giftHint !== undefined) {
    db.prepare('UPDATE participants SET gift_hint = ? WHERE id = ?').run(
      String(giftHint).trim(),
      auth.participant.id
    );
  }
  if (giftReady !== undefined) {
    db.prepare('UPDATE participants SET gift_ready = ? WHERE id = ?').run(
      giftReady ? 1 : 0,
      auth.participant.id
    );
  }
  res.json({ ok: true });
});

// Remove participant during registration (Organizer only)
app.delete('/api/games/:code/participants/:participantId', (req, res) => {
  const game = getGameByCode(req.params.code);
  if (!game) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }
  const auth = resolveAuth(req, game);
  if (!auth.isOrganizer) {
    res.status(403).json({ error: 'Only the organizer can remove participants.' });
    return;
  }
  if (game.status !== 'registration') {
    res.status(400).json({ error: 'Cannot remove participants after assignments have been made.' });
    return;
  }

  const pid = Number(req.params.participantId);
  db.prepare('DELETE FROM participants WHERE id = ? AND game_id = ?').run(pid, game.id);
  res.json({ ok: true });
});

// Assign Someone: Run Secret Santa derangement & email all participants
app.post('/api/games/:code/assign', async (req, res) => {
  try {
    const game = getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the game organizer can initiate Secret Santa assignments.' });
      return;
    }

    if (game.status !== 'registration') {
      res.status(400).json({ error: 'Secret Santa pairs have already been assigned for this game.' });
      return;
    }

    const participants = db
      .prepare('SELECT * FROM participants WHERE game_id = ? ORDER BY id ASC')
      .all(game.id) as unknown as ParticipantRow[];

    if (participants.length < 2) {
      res.status(400).json({
        error: 'At least 2 participants must join before Secret Santa assignments can be made.',
      });
      return;
    }

    const pairs = generateDerangement(participants.map((p) => p.id));

    db.exec('BEGIN');
    try {
      const insertAssign = db.prepare(
        'INSERT INTO assignments (game_id, santa_id, giftee_id) VALUES (?, ?, ?)'
      );
      for (const [santaId, gifteeId] of pairs.entries()) {
        insertAssign.run(game.id, santaId, gifteeId);
      }
      db.prepare("UPDATE games SET status = 'assigned', assigned_at = datetime('now') WHERE id = ?").run(
        game.id
      );
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const baseUrl = getAppBaseUrl();

    // Email every participant privately with their assigned Mortal!
    for (const santa of participants) {
      const gifteeId = pairs.get(santa.id)!;
      const giftee = participants.find((p) => p.id === gifteeId)!;
      const magicUrl = `${baseUrl}/game/${game.code}?token=${santa.access_token}`;

      await sendAndLogEmail({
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
    }

    res.json({ ok: true, assignedCount: participants.length });
  } catch (err) {
    console.error('POST /api/games/:code/assign error:', err);
    res.status(500).json({ error: 'Failed to assign Secret Santa pairs.' });
  }
});

// Submit a daily task / clue to assigned Mortal (automatically sends anonymous email!)
app.post('/api/games/:code/tasks', async (req, res) => {
  try {
    const game = getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = resolveAuth(req, game);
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

    const assignment = db
      .prepare('SELECT giftee_id FROM assignments WHERE game_id = ? AND santa_id = ?')
      .get(game.id, auth.participant.id) as { giftee_id: number } | undefined;

    if (!assignment) {
      res.status(400).json({ error: 'No assignment found for your account.' });
      return;
    }

    const giftee = db
      .prepare('SELECT * FROM participants WHERE id = ?')
      .get(assignment.giftee_id) as unknown as ParticipantRow;

    const { title, message, clueHint = '' } = req.body || {};
    if (!title?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Please provide both a task title and a personalized message.' });
      return;
    }

    const existingCount = (
      db
        .prepare('SELECT COUNT(*) as c FROM tasks WHERE game_id = ? AND santa_id = ?')
        .get(game.id, auth.participant.id) as { c: number }
    ).c;

    const dayNumber = existingCount + 1;

    const result = db
      .prepare(`
        INSERT INTO tasks (game_id, santa_id, giftee_id, day_number, title, message, clue_hint)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        game.id,
        auth.participant.id,
        giftee.id,
        dayNumber,
        title.trim(),
        message.trim(),
        String(clueHint || '').trim()
      );

    const taskId = Number(result.lastInsertRowid);
    const baseUrl = getAppBaseUrl();
    const gifteeMagicUrl = `${baseUrl}/game/${game.code}?token=${giftee.access_token}`;

    // Send anonymous email to Mortal! Never expose sender name/email.
    await sendAndLogEmail({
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
        `Log in to your Kris Kringle dashboard to mark this challenge complete or leave an anonymous reply for your Secret Santa!`,
      ],
      highlightBox: {
        label: `DAY ${dayNumber} CHALLENGE`,
        value: title.trim(),
        subtext: `Gift exchange & reveal on ${game.exchange_date}`,
      },
      ctaLabel: 'Open My Mystery Inbox',
      ctaUrl: gifteeMagicUrl,
      senderLabel: 'your secret santa',
    });

    res.status(201).json({ ok: true, taskId, dayNumber });
  } catch (err) {
    console.error('POST /api/games/:code/tasks error:', err);
    res.status(500).json({ error: 'Failed to send daily task.' });
  }
});

// Mortal marks a received task as completed and optionally replies anonymously
app.post('/api/games/:code/tasks/:taskId/complete', (req, res) => {
  const game = getGameByCode(req.params.code);
  if (!game) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }

  const auth = resolveAuth(req, game);
  if (!auth.participant) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }

  const taskId = Number(req.params.taskId);
  const task = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND game_id = ? AND giftee_id = ?')
    .get(taskId, game.id, auth.participant.id) as unknown as TaskRow | undefined;

  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  const { completed = true, reply } = req.body || {};
  db.prepare(`
    UPDATE tasks
    SET completed = ?,
        completed_at = CASE WHEN ? = 1 THEN COALESCE(completed_at, datetime('now')) ELSE NULL END,
        giftee_reply = COALESCE(?, giftee_reply),
        replied_at = CASE WHEN ? IS NOT NULL AND ? != '' THEN datetime('now') ELSE replied_at END
    WHERE id = ?
  `).run(
    completed ? 1 : 0,
    completed ? 1 : 0,
    reply !== undefined ? String(reply).trim() : null,
    reply !== undefined ? String(reply).trim() : null,
    reply !== undefined ? String(reply).trim() : null,
    task.id
  );

  res.json({ ok: true });
});

// Organizer sends reminder emails to participants who haven't sent a task today
app.post('/api/games/:code/reminders', async (req, res) => {
  try {
    const game = getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }

    const auth = resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the organizer can send daily reminders.' });
      return;
    }

    if (game.status !== 'assigned' && game.status !== 'exchange') {
      res.status(400).json({ error: 'Reminders are available after Secret Santa assignments are made.' });
      return;
    }

    const participants = db
      .prepare('SELECT * FROM participants WHERE game_id = ?')
      .all(game.id) as unknown as ParticipantRow[];

    const today = new Date().toISOString().slice(0, 10);
    const baseUrl = getAppBaseUrl();
    let remindedCount = 0;

    for (const p of participants) {
      const sentToday = (
        db
          .prepare("SELECT COUNT(*) as c FROM tasks WHERE game_id = ? AND santa_id = ? AND date(created_at) = ?")
          .get(game.id, p.id, today) as { c: number }
      ).c;

      if (sentToday === 0) {
        const assignment = db
          .prepare('SELECT giftee_id FROM assignments WHERE game_id = ? AND santa_id = ?')
          .get(game.id, p.id) as { giftee_id: number } | undefined;
        const giftee = assignment ? participants.find((x) => x.id === assignment.giftee_id) : undefined;

        await sendAndLogEmail({
          gameId: game.id,
          gameCode: game.code,
          recipientEmail: p.email,
          recipientName: p.name,
          emailType: 'TASK_REMINDER',
          subject: `[${game.code}] Secret Santa Reminder: Send today's Kris Kringle task!`,
          heading: `Your assigned Mortal is waiting for a task!`,
          preheader: `Send today's anonymous challenge for "${game.name}".`,
          bodyParagraphs: [
            `Hi ${p.name}, a quick reminder that you haven't sent a daily mystery task yet today in "${game.name}".`,
            giftee
              ? `Brighten ${giftee.name}'s inbox with a quick fun challenge, kind note, or hint!`
              : `Hop onto your dashboard and send a quick fun challenge!`,
            `Final gift exchange is on ${game.exchange_date} (Budget: ${formatBudget(game)}).`,
          ],
          ctaLabel: 'Send Today’s Task',
          ctaUrl: `${baseUrl}/game/${game.code}?token=${p.access_token}`,
          senderLabel: 'Kris Kringle',
        });
        remindedCount++;
      }
    }

    res.json({ ok: true, remindedCount });
  } catch (err) {
    console.error('POST /api/games/:code/reminders error:', err);
    res.status(500).json({ error: 'Failed to send reminders.' });
  }
});

// Open Final Gift Exchange & Guessing phase
async function openExchangePhase(game: GameRow) {
  db.prepare("UPDATE games SET status = 'exchange', exchange_opened_at = datetime('now') WHERE id = ?").run(
    game.id
  );
  const participants = db
    .prepare('SELECT * FROM participants WHERE game_id = ?')
    .all(game.id) as unknown as ParticipantRow[];
  const baseUrl = getAppBaseUrl();

  for (const p of participants) {
    await sendAndLogEmail({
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
    });
  }
}

app.post('/api/games/:code/open-exchange', async (req, res) => {
  try {
    const game = getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const auth = resolveAuth(req, game);
    if (!auth.isOrganizer) {
      res.status(403).json({ error: 'Only the organizer can open the gift exchange phase.' });
      return;
    }
    if (game.status !== 'assigned') {
      res.status(400).json({ error: 'Game must be in the assigned phase first.' });
      return;
    }
    await openExchangePhase(game);
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/games/:code/open-exchange error:', err);
    res.status(500).json({ error: 'Failed to open gift exchange phase.' });
  }
});

// Submit guess for who my Secret Santa is
app.post('/api/games/:code/guess', (req, res) => {
  const game = getGameByCode(req.params.code);
  if (!game) {
    res.status(404).json({ error: 'Game not found.' });
    return;
  }
  const auth = resolveAuth(req, game);
  if (!auth.participant) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }
  if (game.status === 'registration' || game.status === 'revealed') {
    res.status(400).json({ error: 'Guessing is only open before the final reveal.' });
    return;
  }

  const { guessedSantaId, giftOpened } = req.body || {};
  if (!guessedSantaId || Number(guessedSantaId) === auth.participant.id) {
    res.status(400).json({ error: 'Please choose another participant as your Secret Santa guess.' });
    return;
  }

  const target = db
    .prepare('SELECT id FROM participants WHERE id = ? AND game_id = ?')
    .get(Number(guessedSantaId), game.id);
  if (!target) {
    res.status(404).json({ error: 'Selected participant not found in this game.' });
    return;
  }

  db.prepare(`
    UPDATE participants
    SET guessed_santa_id = ?, gift_opened = COALESCE(?, gift_opened)
    WHERE id = ?
  `).run(
    Number(guessedSantaId),
    giftOpened !== undefined ? (giftOpened ? 1 : 0) : null,
    auth.participant.id
  );

  res.json({ ok: true });
});

// Reveal All Identities (Organizer only)
app.post('/api/games/:code/reveal', async (req, res) => {
  try {
    const game = getGameByCode(req.params.code);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const auth = resolveAuth(req, game);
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

    db.prepare("UPDATE games SET status = 'revealed', revealed_at = datetime('now') WHERE id = ?").run(
      game.id
    );

    const participants = db
      .prepare('SELECT * FROM participants WHERE game_id = ?')
      .all(game.id) as unknown as ParticipantRow[];
    const assignments = db
      .prepare('SELECT * FROM assignments WHERE game_id = ?')
      .all(game.id) as unknown as Array<{ santa_id: number; giftee_id: number }>;
    const baseUrl = getAppBaseUrl();

    for (const p of participants) {
      const incoming = assignments.find((a) => a.giftee_id === p.id);
      const santa = incoming ? participants.find((x) => x.id === incoming.santa_id) : undefined;
      const guessed = p.guessed_santa_id
        ? participants.find((x) => x.id === p.guessed_santa_id)
        : undefined;
      const wasRight = santa && p.guessed_santa_id === santa.id;

      await sendAndLogEmail({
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
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('POST /api/games/:code/reveal error:', err);
    res.status(500).json({ error: 'Failed to reveal identities.' });
  }
});

// Kris Kringle Mailroom (Email Preview Outbox/Inbox)
app.get('/api/emails', (req, res) => {
  const emailFilter = ((req.query.email as string) || '').trim().toLowerCase();
  const gameCodeFilter = ((req.query.gameCode as string) || '').trim().toUpperCase();

  let query = 'SELECT * FROM emails WHERE 1=1';
  const params: Array<string | number> = [];

  if (emailFilter) {
    query += ' AND LOWER(recipient_email) = ?';
    params.push(emailFilter);
  }
  if (gameCodeFilter) {
    query += ' AND UPPER(game_code) = ?';
    params.push(gameCodeFilter);
  }

  query += ' ORDER BY id DESC LIMIT 80';

  const rows = db.prepare(query).all(...params) as unknown as EmailRow[];
  res.json({
    smtpConfigured: isSmtpConfigured(),
    emails: rows.map((r) => ({
      id: r.id,
      gameCode: r.game_code,
      recipientEmail: r.recipient_email,
      recipientName: r.recipient_name,
      emailType: r.email_type,
      subject: r.subject,
      bodyText: r.body_text,
      bodyHtml: r.body_html,
      senderLabel: r.sender_label,
      deliveryStatus: r.delivery_status,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/emails/:id/read', (req, res) => {
  db.prepare('UPDATE emails SET is_read = 1 WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Scheduled check every 60 seconds: auto-open exchange phase if exchange_date has arrived
setInterval(() => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const dueGames = db
      .prepare("SELECT * FROM games WHERE status = 'assigned' AND exchange_date <= ?")
      .all(today) as unknown as GameRow[];
    for (const g of dueGames) {
      void openExchangePhase(g);
    }
  } catch (err) {
    console.error('[scheduler] error:', err);
  }
}, 60_000);

// Production static serving (if dist/ exists)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Kris Kringle server running on http://localhost:${PORT}`);
});
