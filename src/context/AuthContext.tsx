import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Role, User } from '../types';
import { apiFetch, setApiToken } from '../utils/api';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, role?: Role) => Promise<User>;
  demoLogin: (role: Role) => Promise<User>;
  signup: (payload: {
    role: 'student' | 'organizer';
    name: string;
    email: string;
    password: string;
    roll_number?: string;
    course_year?: string;
    club_name?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  useEffect(() => {
    apiFetch<{ user: User | null }>('/api/auth/me')
      .then((data) => setUser(data.user || null))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string, role?: Role) => {
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, role }),
    });
    setApiToken(data.token);
    setUser(data.user);
    notify(`Welcome back, ${data.user.name}!`, 'success');
    return data.user;
  };

  const demoLogin = async (role: Role) => {
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setApiToken(data.token);
    setUser(data.user);
    notify(`Signed in as Demo ${role[0].toUpperCase() + role.slice(1)}: ${data.user.name}`, 'success');
    return data.user;
  };

  const signup = async (payload: {
    role: 'student' | 'organizer';
    name: string;
    email: string;
    password: string;
    roll_number?: string;
    course_year?: string;
    club_name?: string;
  }) => {
    const data = await apiFetch<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setApiToken(data.token);
    setUser(data.user);
    notify(`Account created! Welcome to Event Hive, ${data.user.name}.`, 'success');
    return data.user;
  };

  const logout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setApiToken(null);
    setUser(null);
    notify('Signed out of Event Hive.', 'info');
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, demoLogin, signup, logout, notify }}>
      {children}
      {/* Toast Notification Stack */}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg border backdrop-blur-md transition-all ${
              t.tone === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : t.tone === 'error'
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
