import { AuthUser, DashboardPayload, EmailItem, GamePublic, ParticipantPublic } from './types';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getStats: () =>
    request<{ gamesCount: number; tasksCount: number; emailsCount: number; smtpConfigured: boolean }>('/api/stats'),

  createGame: (payload: {
    groupName: string;
    description?: string;
    creatorName: string;
    creatorEmail: string;
    creatorParticipates: boolean;
    creatorGiftHint?: string;
    currency: string;
    budgetMin: number;
    budgetMax: number;
    startDate: string;
    exchangeDate: string;
  }) =>
    request<{
      game: GamePublic;
      inviteUrl: string;
      magicUrl: string;
      accessToken: string;
      accessPin: string;
      participantId: number | null;
    }>('/api/games', { method: 'POST', body: JSON.stringify(payload) }),

  getLobby: (code: string) =>
    request<{
      game: GamePublic;
      participantCount: number;
      participants: ParticipantPublic[];
      isAuthenticated: boolean;
      isOrganizer: boolean;
    }>(`/api/games/${encodeURIComponent(code)}`),

  joinGame: (code: string, payload: { name: string; email: string; giftHint?: string }) =>
    request<{
      participant: { id: number; name: string; email: string; giftHint: string };
      accessToken: string;
      accessPin: string;
      magicUrl: string;
    }>(`/api/games/${encodeURIComponent(code)}/join`, { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload: {
    gameCode: string;
    email?: string;
    pin?: string;
    token?: string;
    sendPinEmail?: boolean;
  }) =>
    request<{ ok: boolean; gameCode?: string; pinEmailSent?: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAuthMe: () =>
    request<{
      user: AuthUser | null;
      googleClientId: string | null;
      googleConfigured: boolean;
    }>('/api/auth/me'),

  googleLogin: (credential: string) =>
    request<{ ok: boolean; user: AuthUser }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    }),

  registerAccount: (payload: { name: string; email: string; password: string }) =>
    request<{ ok: boolean; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  signInAccount: (payload: { email: string; password: string }) =>
    request<{ ok: boolean; user: AuthUser }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getMyGames: () =>
    request<{
      activeEmail: string;
      user?: AuthUser | null;
      games: Array<{
        code: string;
        name: string;
        status: string;
        exchangeDate: string;
        budget: string;
        role: string;
      }>;
    }>('/api/my-games'),

  getDashboard: (code: string, token?: string | null) =>
    request<DashboardPayload>(
      `/api/games/${encodeURIComponent(code)}/dashboard${token ? `?token=${encodeURIComponent(token)}` : ''}`
    ),

  updateConfig: (
    code: string,
    payload: Partial<{
      name: string;
      description: string;
      currency: string;
      budgetMin: number;
      budgetMax: number;
      startDate: string;
      exchangeDate: string;
    }>
  ) =>
    request<{ game: GamePublic }>(`/api/games/${encodeURIComponent(code)}/config`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateMe: (code: string, payload: { giftHint?: string; giftReady?: boolean }) =>
    request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/me`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  removeParticipant: (code: string, participantId: number) =>
    request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/participants/${participantId}`, {
      method: 'DELETE',
    }),

  assignPairs: (code: string) =>
    request<{ ok: boolean; assignedCount: number }>(`/api/games/${encodeURIComponent(code)}/assign`, {
      method: 'POST',
    }),

  sendTask: (code: string, payload: { title: string; message: string; clueHint?: string }) =>
    request<{
      ok: boolean;
      taskId: number;
      dayNumber: number;
      deliveryStatus?: string;
      deliveryError?: string;
      gifteeEmail?: string;
    }>(`/api/games/${encodeURIComponent(code)}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeTask: (code: string, taskId: number, payload: { completed: boolean; reply?: string }) =>
    request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/tasks/${taskId}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendReminders: (code: string) =>
    request<{ ok: boolean; remindedCount: number }>(`/api/games/${encodeURIComponent(code)}/reminders`, {
      method: 'POST',
    }),

  openExchange: (code: string) =>
    request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/open-exchange`, {
      method: 'POST',
    }),

  submitGuess: (code: string, payload: { guessedSantaId: number; giftOpened?: boolean }) =>
    request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/guess`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revealGame: (code: string) =>
    request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/reveal`, {
      method: 'POST',
    }),

  getEmails: (params?: { email?: string; gameCode?: string }) => {
    const qs = new URLSearchParams();
    if (params?.email) qs.set('email', params.email);
    if (params?.gameCode) qs.set('gameCode', params.gameCode);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      smtpConfigured: boolean;
      emailTransport?: 'brevo' | 'resend' | 'smtp' | 'none';
      emails: EmailItem[];
    }>(`/api/emails${suffix}`);
  },

  markEmailRead: (id: number) =>
    request<{ ok: boolean }>(`/api/emails/${id}/read`, { method: 'POST' }),
};
