import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { api, setUnauthorizedHandler, tokenStore } from '@/api/client';
import { useMe } from '@/api/queries';
import type { User } from '@/types/auth';

type AuthValue = {
  token: string | null;
  user: User | undefined;
  logIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  logOut: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [token, setToken] = useState(tokenStore.get);
  const me = useMe(!!token);

  const logOut = useCallback(() => {
    const current = tokenStore.get();
    tokenStore.set(null);
    setToken(null);
    client.clear();
    if (current) api('/api/v1/auth/logout', { method: 'DELETE' }).catch(() => {});
  }, [client]);

  // An expired or revoked session signs out wherever it's noticed.
  useEffect(() => {
    setUnauthorizedHandler(logOut);
    return () => setUnauthorizedHandler(null);
  }, [logOut]);

  /** Log in, sign up or continue with Apple/Google: each returns a session. */
  const start = useCallback(
    async (path: string, body: unknown) => {
      const data = await api<{ user: User; token: string }>(path, { method: 'POST', body });
      tokenStore.set(data.token);
      client.setQueryData(['me'], data.user);
      setToken(data.token);
    },
    [client],
  );
  const logIn = useCallback((email: string, password: string) => start('/api/v1/auth/login', { user: { email, password } }), [start]);
  const signUp = useCallback((email: string, password: string) => start('/api/v1/auth/signup', { user: { email, password } }), [start]);

  const value = useMemo(
    () => ({ token, user: me.data, logIn, signUp, logOut }),
    [token, me.data, logIn, signUp, logOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

/** Signed-in pages: without a session, Log in, then back to where they were going. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const location = useLocation();
  if (!token) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}
