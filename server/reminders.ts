import { executeSql, queryAll, GameRow, ParticipantRow } from './db.ts';
import { formatBudget, sendAndLogEmail } from './emailService.ts';

export function getLocalDateAndHour(
  now: Date = new Date(),
  timeZone: string = process.env.REMINDER_TIMEZONE?.trim() || 'Asia/Kolkata'
): { localDate: string; localHour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const map = new Map(parts.map((p) => [p.type, p.value]));
  const year = map.get('year') || '1970';
  const month = map.get('month') || '01';
  const day = map.get('day') || '01';
  const hourRaw = Number(map.get('hour') ?? '0');

  return {
    localDate: `${year}-${month}-${day}`,
    localHour: Number.isFinite(hourRaw) ? hourRaw % 24 : 0,
  };
}

function sqlDateTimeToLocalDate(sqlDateTime: string, timeZone: string): string {
  const iso = sqlDateTime.includes('T')
    ? sqlDateTime
    : `${sqlDateTime.replace(' ', 'T')}Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return sqlDateTime.slice(0, 10);
  }
  return getLocalDateAndHour(parsed, timeZone).localDate;
}

export async function runMorningTaskReminders(options: {
  now?: Date;
  baseUrl: string;
  timeZone?: string;
  morningHour?: number;
}): Promise<{ checkedGames: number; sentCount: number; skippedBeforeMorning: boolean }> {
  const timeZone = options.timeZone || process.env.REMINDER_TIMEZONE?.trim() || 'Asia/Kolkata';
  const morningHour =
    options.morningHour ?? Number(process.env.MORNING_REMINDER_HOUR ?? 8);
  const { localDate, localHour } = getLocalDateAndHour(options.now, timeZone);

  if (localHour < morningHour) {
    return { checkedGames: 0, sentCount: 0, skippedBeforeMorning: true };
  }

  const activeGames = await queryAll<GameRow>(
    `SELECT * FROM games
     WHERE status IN ('assigned', 'exchange')
       AND start_date <= ?
       AND exchange_date >= ?`,
    [localDate, localDate]
  );

  let sentCount = 0;

  for (const game of activeGames) {
    const [participants, assignments, tasks, sentReminders] = await Promise.all([
      queryAll<ParticipantRow>('SELECT * FROM participants WHERE game_id = ?', [game.id]),
      queryAll<{ santa_id: number; giftee_id: number }>(
        'SELECT santa_id, giftee_id FROM assignments WHERE game_id = ?',
        [game.id]
      ),
      queryAll<{ santa_id: number; created_at: string }>(
        'SELECT santa_id, created_at FROM tasks WHERE game_id = ?',
        [game.id]
      ),
      queryAll<{ santa_id: number }>(
        'SELECT santa_id FROM morning_reminders WHERE game_id = ? AND reminder_date = ?',
        [game.id, localDate]
      ),
    ]);

    const participantById = new Map(participants.map((p) => [Number(p.id), p]));
    const alreadySentTaskToday = new Set(
      tasks
        .filter((t) => sqlDateTimeToLocalDate(t.created_at, timeZone) === localDate)
        .map((t) => Number(t.santa_id))
    );
    const alreadyRemindedToday = new Set(sentReminders.map((r) => Number(r.santa_id)));

    for (const pair of assignments) {
      const santaId = Number(pair.santa_id);
      const gifteeId = Number(pair.giftee_id);

      if (alreadySentTaskToday.has(santaId) || alreadyRemindedToday.has(santaId)) {
        continue;
      }

      const santa = participantById.get(santaId);
      const giftee = participantById.get(gifteeId);
      if (!santa || !giftee) continue;

      const insertRes = await executeSql(
        `INSERT OR IGNORE INTO morning_reminders (game_id, santa_id, reminder_date)
         VALUES (?, ?, ?)`,
        [game.id, santaId, localDate]
      );
      if (insertRes.rowsAffected === 0) {
        continue;
      }

      alreadyRemindedToday.add(santaId);
      sentCount += 1;

      await sendAndLogEmail({
        gameId: game.id,
        gameCode: game.code,
        recipientEmail: santa.email,
        recipientName: santa.name,
        emailType: 'TASK_REMINDER',
        subject: `[${game.code}] Morning Reminder: Assign today's task to ${giftee.name}!`,
        heading: `Good morning! Assign today's task to ${giftee.name}`,
        preheader: `Open your Secret Santa dashboard to assign today's anonymous task to ${giftee.name}.`,
        bodyParagraphs: [
          `Good morning, ${santa.name}!`,
          `You haven't assigned today's Kris Kringle task yet for ${giftee.name} in "${game.name}".`,
          `Click "Assign Task" below to go straight to your dashboard and send a fun mystery task or clue anonymously to ${giftee.name}.`,
        ],
        highlightBox: {
          label: 'ASSIGN TODAY’S TASK TO',
          value: giftee.name,
          subtext: giftee.gift_hint
            ? `Their wishlist hint: ${giftee.gift_hint}`
            : `Budget: ${formatBudget(game)} · Gift exchange: ${game.exchange_date}`,
        },
        ctaLabel: 'Assign Task',
        ctaUrl: `${options.baseUrl}/game/${game.code}?token=${santa.access_token}&tab=mission`,
        senderLabel: 'Kris Kringle',
      });
    }
  }

  return { checkedGames: activeGames.length, sentCount, skippedBeforeMorning: false };
}
