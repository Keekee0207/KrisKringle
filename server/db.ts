import { createClient, Client, InValue } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

let clientInstance: Client | null = null;

export function isTursoConfigured(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

export function getDbClient(): Client {
  if (clientInstance) return clientInstance;

  if (isTursoConfigured()) {
    clientInstance = createClient({
      url: process.env.TURSO_DATABASE_URL!,
      authToken: process.env.TURSO_AUTH_TOKEN!,
    });
    return clientInstance;
  }

  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'kris-kringle.db');
  const fileUrl = `file:${dbPath.replace(/\\/g, '/')}`;
  clientInstance = createClient({ url: fileUrl });
  return clientInstance;
}

export async function initDb(): Promise<void> {
  const client = getDbClient();
  const statements = [
    `PRAGMA foreign_keys = ON`,
    `CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      currency TEXT NOT NULL DEFAULT '$',
      budget_min INTEGER NOT NULL DEFAULT 10,
      budget_max INTEGER NOT NULL DEFAULT 30,
      start_date TEXT NOT NULL,
      exchange_date TEXT NOT NULL,
      organizer_name TEXT NOT NULL,
      organizer_email TEXT NOT NULL,
      organizer_participates INTEGER NOT NULL DEFAULT 1,
      organizer_token TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'registration',
      assigned_at TEXT,
      exchange_opened_at TEXT,
      revealed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      gift_hint TEXT NOT NULL DEFAULT '',
      is_organizer INTEGER NOT NULL DEFAULT 0,
      access_token TEXT NOT NULL,
      access_pin TEXT NOT NULL,
      guessed_santa_id INTEGER REFERENCES participants(id) ON DELETE SET NULL,
      gift_ready INTEGER NOT NULL DEFAULT 0,
      gift_opened INTEGER NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(game_id, email)
    )`,
    `CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      santa_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      giftee_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(game_id, santa_id),
      UNIQUE(game_id, giftee_id)
    )`,
    `CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      santa_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      giftee_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      day_number INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      clue_hint TEXT NOT NULL DEFAULT '',
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      giftee_reply TEXT NOT NULL DEFAULT '',
      replied_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER REFERENCES games(id) ON DELETE CASCADE,
      game_code TEXT NOT NULL DEFAULT '',
      recipient_email TEXT NOT NULL,
      recipient_name TEXT NOT NULL DEFAULT '',
      email_type TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      body_html TEXT NOT NULL,
      sender_label TEXT NOT NULL DEFAULT 'Kris Kringle',
      delivery_status TEXT NOT NULL DEFAULT 'simulated',
      smtp_message_id TEXT NOT NULL DEFAULT '',
      delivery_error TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS morning_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      santa_id INTEGER NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      reminder_date TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(game_id, santa_id, reminder_date)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_participants_game_id ON participants(game_id)`,
    `CREATE INDEX IF NOT EXISTS idx_participants_email ON participants(LOWER(email))`,
    `CREATE INDEX IF NOT EXISTS idx_games_organizer_email ON games(LOWER(organizer_email))`,
    `CREATE INDEX IF NOT EXISTS idx_assignments_game_santa ON assignments(game_id, santa_id)`,
    `CREATE INDEX IF NOT EXISTS idx_tasks_game_santa ON tasks(game_id, santa_id)`,
    `CREATE INDEX IF NOT EXISTS idx_tasks_game_giftee ON tasks(game_id, giftee_id)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_unread ON emails(is_read)`,
    `CREATE INDEX IF NOT EXISTS idx_emails_game_recipient ON emails(game_code, LOWER(recipient_email))`,
  ];

  for (const sql of statements) {
    await client.execute(sql);
  }

  // Safe migration for existing DBs created before delivery_error column existed
  try {
    await client.execute("ALTER TABLE emails ADD COLUMN delivery_error TEXT NOT NULL DEFAULT ''");
  } catch {
    // Column already exists
  }
}

export async function queryAll<T>(sql: string, args: InValue[] = []): Promise<T[]> {
  const res = await getDbClient().execute({ sql, args });
  return res.rows as unknown as T[];
}

export async function queryOne<T>(sql: string, args: InValue[] = []): Promise<T | undefined> {
  const res = await getDbClient().execute({ sql, args });
  return (res.rows[0] as unknown as T) ?? undefined;
}

export async function executeSql(
  sql: string,
  args: InValue[] = []
): Promise<{ lastInsertRowid: number; rowsAffected: number }> {
  const res = await getDbClient().execute({ sql, args });
  return {
    lastInsertRowid: Number(res.lastInsertRowid ?? 0),
    rowsAffected: res.rowsAffected,
  };
}

export async function executeBatch(
  statements: Array<{ sql: string; args?: InValue[] }>
): Promise<void> {
  await getDbClient().batch(
    statements.map((s) => ({ sql: s.sql, args: s.args ?? [] })),
    'write'
  );
}

export interface GameRow {
  id: number;
  code: string;
  name: string;
  description: string;
  currency: string;
  budget_min: number;
  budget_max: number;
  start_date: string;
  exchange_date: string;
  organizer_name: string;
  organizer_email: string;
  organizer_participates: number;
  organizer_token: string;
  status: 'registration' | 'assigned' | 'exchange' | 'revealed';
  assigned_at: string | null;
  exchange_opened_at: string | null;
  revealed_at: string | null;
  created_at: string;
}

export interface ParticipantRow {
  id: number;
  game_id: number;
  name: string;
  email: string;
  gift_hint: string;
  is_organizer: number;
  access_token: string;
  access_pin: string;
  guessed_santa_id: number | null;
  gift_ready: number;
  gift_opened: number;
  joined_at: string;
}

export interface AssignmentRow {
  id: number;
  game_id: number;
  santa_id: number;
  giftee_id: number;
  created_at: string;
}

export interface TaskRow {
  id: number;
  game_id: number;
  santa_id: number;
  giftee_id: number;
  day_number: number;
  title: string;
  message: string;
  clue_hint: string;
  completed: number;
  completed_at: string | null;
  giftee_reply: string;
  replied_at: string | null;
  created_at: string;
}

export interface EmailRow {
  id: number;
  game_id: number | null;
  game_code: string;
  recipient_email: string;
  recipient_name: string;
  email_type: string;
  subject: string;
  body_text: string;
  body_html: string;
  sender_label: string;
  delivery_status: string;
  smtp_message_id: string;
  delivery_error?: string;
  is_read: number;
  created_at: string;
}

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generateGameCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `KRIS-${suffix}`;
}

export function generateToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function generatePin(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pin = '';
  for (let i = 0; i < 6; i++) {
    pin += chars[crypto.randomInt(0, chars.length)];
  }
  return pin;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
