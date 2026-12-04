import type { FieldErrors } from '@/types/api';

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const TIMEOUT_MS = 15_000;
const TOKEN_KEY = 'nudj.auth.token';

export const MESSAGES = {
  offline: "Couldn’t connect. Check your internet connection and try again.",
  timeout: 'Nudj is taking too long to respond. Please try again.',
  server: 'Something went wrong on our side. Please try again in a moment.',
  generic: 'Something went wrong. Please try again.',
  notFound: "We couldn’t find that. It may have been removed.",
} as const;

export class ApiError extends Error {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  readonly fieldErrors: FieldErrors;

  constructor(message: string, status: number, fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

// The session token, kept in localStorage like the app keeps it in secure storage.
// Assumption to check with nudj-rails: a browser session may be better as an httpOnly cookie.
export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string | null) => {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* private mode: the session lasts until reload */
    }
  },
};

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

/** Same messages as the app: server text only where Rails writes it for people. */
function messageFor(status: number, server: unknown): string {
  const text = typeof server === 'string' && server.trim() ? server : null;
  if (status >= 500) return MESSAGES.server;
  if (status === 404) return MESSAGES.notFound;
  if ([401, 403, 409, 422, 426, 429].includes(status) && text) return text;
  return MESSAGES.generic;
}

type Options = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown };

/** JSON request against nudj-rails. Throws ApiError with a message safe to show. */
export async function api<T>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  const token = tokenStore.get();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(controller.signal.aborted ? MESSAGES.timeout : MESSAGES.offline, 0);
  } finally {
    clearTimeout(timeout);
  }

  const text = response.status === 204 ? '' : await response.text().catch(() => '');
  let data: Record<string, unknown> | null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(response.ok ? MESSAGES.generic : messageFor(response.status, null), response.status);
  }
  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    throw new ApiError(
      messageFor(response.status, data?.error),
      response.status,
      (data?.errors as FieldErrors | undefined) ?? {},
    );
  }
  return data as T;
}
