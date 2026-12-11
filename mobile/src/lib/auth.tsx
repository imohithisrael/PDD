import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, get, refreshSession, sessionRestored, setAccessToken, setSessionExpiredHandler } from './api';
import { useTheme } from './theme';
import { useToast } from './toast';
import type { Preferences, User } from './types';

interface AuthState {
  user: User | null;
  preferences: Preferences | null;
  status: 'loading' | 'signed-in' | 'signed-out';
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  startDemo: () => Promise<User>;
  logout: () => Promise<void>;
  logoutEverywhere: () => Promise<void>;
  reload: () => Promise<void>;
}

const AuthCtx = createContext<AuthState>(null as unknown as AuthState);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { setChoice } = useTheme();

  const reload = useCallback(async () => {
    const me = await get<{ user: User; preferences: Preferences }>('/auth/me');
    setUser(me.user);
    setPreferences(me.preferences);
    if (me.preferences?.theme) setChoice(me.preferences.theme);
    setStatus('signed-in');
  }, [setChoice]);

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setPreferences(null);
    setStatus('signed-out');
    queryClient.clear(); // nothing from the last person's session stays in memory
  }, [queryClient]);

  // On launch, try to restore the session from the refresh cookie the phone kept.
  useEffect(() => {
    (async () => {
      const token = await refreshSession();
      sessionRestored();
      if (!token) return setStatus('signed-out');
      try {
        await reload();
      } catch {
        clear();
      }
    })();
  }, [reload, clear]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      clear();
      notify('Your session expired. Sign in again to continue.', 'info');
    });
  }, [clear, notify]);

  const login = async (email: string, password: string) => {
    const r = await api.post('/auth/login', { email, password });
    setAccessToken(r.data.data.accessToken);
    await reload();
    return r.data.data.user as User;
  };
  const register = async (name: string, email: string, password: string) => {
    const r = await api.post('/auth/register', { name, email, password });
    setAccessToken(r.data.data.accessToken);
    await reload();
    return r.data.data.user as User;
  };
  // "Try the demo": the API makes a private synthetic account for this phone and signs it in.
  const startDemo = async () => {
    const r = await api.post('/auth/demo', {}, { timeout: 90000 });
    setAccessToken(r.data.data.accessToken);
    await reload();
    return r.data.data.user as User;
  };
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      clear();
    }
  };
  const logoutEverywhere = async () => {
    try {
      await api.post('/auth/logout-all');
    } finally {
      clear();
    }
  };

  return <AuthCtx.Provider value={{ user, preferences, status, login, register, startDemo, logout, logoutEverywhere, reload }}>{children}</AuthCtx.Provider>;
}
