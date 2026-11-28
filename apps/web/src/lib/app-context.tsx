'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, getMe, logout as endSession, Role, User } from '@/lib/api';

interface AppState {
  /** null when nobody is logged in, or until the first check ends (see `ready`). */
  user: User | null;
  ready: boolean;
  /** Set when the API could not be reached, as opposed to "not logged in". */
  error: string | null;
  setUser: (user: User) => void;
  logout: () => Promise<void>;
  /** Opens the login dialog over the current page. */
  askLogin: () => void;
  /** A short message at the corner of the screen. */
  notify: (message: string, error?: boolean) => void;
}

const AppContext = createContext<AppState | null>(null);

export function useApp() {
  const state = useContext(AppContext);
  if (!state) throw new Error('useApp needs AppProvider');
  return state;
}

/** Where each role starts after logging in. */
export function homeFor(role: Role) {
  if (role === 'DESIGNER') return '/designer';
  if (role === 'ADMIN') return '/admin';
  if (role === 'PRODUCTION') return '/workshop';
  return '/';
}

export function AppProvider({
  children,
  onAskLogin,
  onNotify,
}: {
  children: React.ReactNode;
  onAskLogin: () => void;
  onNotify: (message: string, error: boolean) => void;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMe()
      .then(setUser)
      .catch((e: ApiError) => {
        if (e.status !== 401) setError(e.message);
      })
      .finally(() => setReady(true));
  }, []);

  /** Ends the session and opens the home page fresh, so no page is left holding the old user. */
  const logout = useCallback(async () => {
    // Leaves even if the API is unreachable; the next request shows that problem.
    await endSession().catch(() => undefined);
    window.location.assign('/');
  }, []);

  const notify = useCallback(
    (message: string, isError = false) => onNotify(message, isError),
    [onNotify],
  );

  return (
    <AppContext.Provider
      value={{ user, ready, error, setUser, logout, askLogin: onAskLogin, notify }}
    >
      {children}
    </AppContext.Provider>
  );
}
