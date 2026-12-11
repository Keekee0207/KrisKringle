import { AuthUser, DashboardPayload, EmailItem, GamePublic, ParticipantPublic } from './types';

type MyGamesResponse = {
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
};

const dashboardCache = new Map<string, { payload: DashboardPayload; ts: number }>();
let myGamesCache: { payload: MyGamesResponse; ts: number } | null = null;

export function clearApiCache() {
  dashboardCache.clear();
  myGamesCache = null;
}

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
  getCachedMyGames: (): MyGamesResponse | null => myGamesCache?.payload ?? null,

  getCachedDashboard: (code: string): DashboardPayload | null =>
    dashboardCache.get(code.trim().toUpperCase())?.payload ?? null,

  getStats: () =>
    request<{ gamesCount: number; tasksCount: number; emailsCount: number; smtpConfigured: boolean }>('/api/stats'),

  createGame: async (payload: {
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
  }) => {
    const res = await request<{
      game: GamePublic;
      inviteUrl: string;
      magicUrl: string;
      accessToken: string;
      accessPin: string;
      participantId: number | null;
    }>('/api/games', { method: 'POST', body: JSON.stringify(payload) });
    clearApiCache();
    return res;
  },

  getLobby: (code: string) =>
    request<{
      game: GamePublic;
      participantCount: number;
      participants: ParticipantPublic[];
      isAuthenticated: boolean;
      isOrganizer: boolean;
    }>(`/api/games/${encodeURIComponent(code)}`),

  joinGame: async (code: string, payload: { name: string; email: string; giftHint?: string }) => {
    const res = await request<{
      participant: { id: number; name: string; email: string; giftHint: string };
      accessToken: string;
      accessPin: string;
      magicUrl: string;
    }>(`/api/games/${encodeURIComponent(code)}/join`, { method: 'POST', body: JSON.stringify(payload) });
    clearApiCache();
    return res;
  },

  login: async (payload: {
    gameCode: string;
    email?: string;
    pin?: string;
    token?: string;
    sendPinEmail?: boolean;
  }) => {
    const res = await request<{ ok: boolean; gameCode?: string; pinEmailSent?: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    clearApiCache();
    return res;
  },

  getAuthMe: () =>
    request<{
      user: AuthUser | null;
      googleClientId: string | null;
      googleConfigured: boolean;
    }>('/api/auth/me'),

  googleLogin: async (credential: string) => {
    const res = await request<{ ok: boolean; user: AuthUser }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    clearApiCache();
    return res;
  },

  registerAccount: async (payload: { name: string; email: string; password: string }) => {
    const res = await request<{ ok: boolean; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    clearApiCache();
    return res;
  },

  signInAccount: async (payload: { email: string; password: string }) => {
    const res = await request<{ ok: boolean; user: AuthUser }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    clearApiCache();
    return res;
  },

  logout: async () => {
    const res = await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    clearApiCache();
    return res;
  },

  getMyGames: async (): Promise<MyGamesResponse> => {
    const res = await request<MyGamesResponse>('/api/my-games');
    myGamesCache = { payload: res, ts: Date.now() };
    return res;
  },

  getDashboard: async (code: string, token?: string | null) => {
    const res = await request<DashboardPayload>(
      `/api/games/${encodeURIComponent(code)}/dashboard${token ? `?token=${encodeURIComponent(token)}` : ''}`
    );
    dashboardCache.set(code.trim().toUpperCase(), { payload: res, ts: Date.now() });
    return res;
  },

  updateConfig: async (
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
  ) => {
    const res = await request<{ game: GamePublic }>(`/api/games/${encodeURIComponent(code)}/config`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    clearApiCache();
    return res;
  },

  updateMe: async (code: string, payload: { giftHint?: string; giftReady?: boolean }) => {
    const res = await request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/me`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    dashboardCache.delete(code.trim().toUpperCase());
    return res;
  },

  removeParticipant: async (code: string, participantId: number) => {
    const res = await request<{ ok: boolean }>(
      `/api/games/${encodeURIComponent(code)}/participants/${participantId}`,
      { method: 'DELETE' }
    );
    dashboardCache.delete(code.trim().toUpperCase());
    return res;
  },

  assignPairs: async (code: string) => {
    const res = await request<{ ok: boolean; assignedCount: number }>(
      `/api/games/${encodeURIComponent(code)}/assign`,
      { method: 'POST' }
    );
    clearApiCache();
    return res;
  },

  sendTask: async (code: string, payload: { title: string; message: string; clueHint?: string }) => {
    const res = await request<{
      ok: boolean;
      taskId: number;
      dayNumber: number;
      deliveryStatus?: string;
      deliveryError?: string;
      gifteeEmail?: string;
    }>(`/api/games/${encodeURIComponent(code)}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    dashboardCache.delete(code.trim().toUpperCase());
    return res;
  },

  completeTask: async (code: string, taskId: number, payload: { completed: boolean; reply?: string }) => {
    const res = await request<{ ok: boolean }>(
      `/api/games/${encodeURIComponent(code)}/tasks/${taskId}/complete`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
    dashboardCache.delete(code.trim().toUpperCase());
    return res;
  },

  sendReminders: (code: string) =>
    request<{ ok: boolean; remindedCount: number }>(`/api/games/${encodeURIComponent(code)}/reminders`, {
      method: 'POST',
    }),

  openExchange: async (code: string) => {
    const res = await request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/open-exchange`, {
      method: 'POST',
    });
    clearApiCache();
    return res;
  },

  submitGuess: async (code: string, payload: { guessedSantaId: number; giftOpened?: boolean }) => {
    const res = await request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/guess`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    dashboardCache.delete(code.trim().toUpperCase());
    return res;
  },

  revealGame: async (code: string) => {
    const res = await request<{ ok: boolean }>(`/api/games/${encodeURIComponent(code)}/reveal`, {
      method: 'POST',
    });
    clearApiCache();
    return res;
  },

  getUnreadCount: () => request<{ unreadCount: number }>('/api/emails/unread-count'),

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
