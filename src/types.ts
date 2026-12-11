export type GameStatus = 'registration' | 'assigned' | 'exchange' | 'revealed';

export interface AuthUser {
  email: string;
  name: string;
  picture: string;
}

export interface GamePublic {
  id: number;
  code: string;
  name: string;
  description: string;
  currency: string;
  budgetMin: number;
  budgetMax: number;
  startDate: string;
  exchangeDate: string;
  organizerName: string;
  organizerParticipates: boolean;
  status: GameStatus;
  assignedAt: string | null;
  exchangeOpenedAt: string | null;
  revealedAt: string | null;
  createdAt: string;
}

export interface ParticipantPublic {
  id: number;
  name: string;
  giftHint?: string;
  isOrganizer: boolean;
  joinedAt: string;
}

export interface SentTask {
  id: number;
  game_id: number;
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

export interface ReceivedTask {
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
}

export interface OrganizerStat {
  id: number;
  name: string;
  email: string;
  isOrganizer: boolean;
  tasksSentCount: number;
  hasTaskToday: boolean;
  hasGuessed: boolean;
  giftReady: boolean;
  accessPin?: string;
}

export interface DashboardPayload {
  game: GamePublic;
  inviteUrl: string;
  isOrganizer: boolean;
  me: {
    id: number;
    name: string;
    email: string;
    giftHint: string;
    isOrganizer: boolean;
    guessedSantaId: number | null;
    giftReady: boolean;
    giftOpened: boolean;
    accessPin: string;
  } | null;
  participants: ParticipantPublic[];
  myGiftee: {
    id: number;
    name: string;
    email: string;
    giftHint: string;
  } | null;
  sentTasks: SentTask[];
  receivedTasks: ReceivedTask[];
  organizerStats: OrganizerStat[] | null;
  reveal: {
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
  } | null;
}

export interface EmailItem {
  id: number;
  gameCode: string;
  recipientEmail: string;
  recipientName: string;
  emailType: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  senderLabel: string;
  deliveryStatus: string;
  deliveryError?: string;
  isRead: boolean;
  createdAt: string;
}
