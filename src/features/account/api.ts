import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { ApiError, MESSAGES, api, tokenStore } from '@/api/client';
import { keys } from '@/api/queries';
import type { AccountDeletionFeedback, EmailChangeParams, PasswordChangeParams, PreferencesParams, ProfileParams, SearchStatusParams, User } from '@/types/auth';

/** A message to show for any caught error. */
export const errorMessage = (error: unknown) => (error instanceof ApiError ? error.message : MESSAGES.generic);

/** A Rails field error as a sentence: "is too short (minimum is 8 characters)" → "Password is too short (minimum is 8 characters)." */
export function fieldMessage(error: unknown, field: string, label: string): string | undefined {
  const text = error instanceof ApiError ? error.fieldErrors[field]?.[0] : undefined;
  if (!text) return undefined;
  const sentence = /^[a-z]/.test(text) ? `${label} ${text}` : text;
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

/** The app's services/auth.ts account calls. Each one updates the signed-in user and reloads what depends on it. */
export function useAccountApi() {
  const client = useQueryClient();

  const took = useCallback(
    (user: User) => {
      client.setQueryData(keys.me, user);
      // Search status and the goal change Today, the goal tool and reminders: reload everything else.
      client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== keys.me[0] });
      return user;
    },
    [client],
  );

  return useMemo(
    () => ({
      updateMe: (user: ProfileParams | SearchStatusParams | PreferencesParams) =>
        api<{ user: User }>('/api/v1/auth/me', { method: 'PATCH', body: { user } }).then((d) => took(d.user)),

      changeEmail: (user: EmailChangeParams) =>
        api<{ user: User }>('/api/v1/auth/email', { method: 'PATCH', body: { user } }).then((d) => took(d.user)),

      resendEmailChange: () => api<{ user: User }>('/api/v1/auth/email/resend', { method: 'POST' }).then((d) => took(d.user)),

      cancelEmailChange: () => api<{ user: User }>('/api/v1/auth/email', { method: 'DELETE' }).then((d) => took(d.user)),

      /** Returns a new token: every other session ends. */
      changePassword: async (user: PasswordChangeParams) => {
        const data = await api<{ user: User; token: string }>('/api/v1/auth/password', { method: 'PATCH', body: { user } });
        tokenStore.set(data.token);
        return took(data.user);
      },

      requestPasswordReset: (email: string) => api<null>('/api/v1/auth/password-reset', { method: 'POST', body: { user: { email } } }),

      /** Without `password` the server may answer 403, asking for it. */
      deleteAccount: (password: string | undefined, feedback: AccountDeletionFeedback) =>
        api<null>('/api/v1/auth/account', { method: 'DELETE', body: { ...(password !== undefined && { password }), ...feedback } }),
    }),
    [took],
  );
}
