import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Me } from '../../shared/schema';
import { api } from './api';

type Ctx = {
  user: Me | null | undefined;
  setUser: (u: Me | null) => void;
  unread: number;
  refreshUnread: () => void;
  toast: (msg: string) => void;
  demo: (role: 'donor' | 'receiver') => Promise<Me>;
  logout: () => Promise<void>;
};
const C = createContext<Ctx>(null!);
export const useSession = () => useContext(C);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null | undefined>(undefined);
  const [unread, setUnread] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { api<Me | null>('/auth/me').then(setUser).catch(() => setUser(null)); }, []);

  const refreshUnread = useCallback(() => {
    if (!user) return setUnread(0);
    api<{ count: number }>('/notifications/unread-count').then((r) => setUnread(r.count)).catch(() => {});
  }, [user]);

  useEffect(() => {
    refreshUnread();
    if (!user) return;
    const t = setInterval(() => document.visibilityState === 'visible' && refreshUnread(), 60_000);
    return () => clearInterval(t);
  }, [user, refreshUnread]);

  const toast = useCallback((m: string) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 3200);
  }, []);

  const demo = async (role: 'donor' | 'receiver') => {
    const u = await api<Me>('/auth/demo', { body: { role } });
    setUser(u);
    return u;
  };
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
  };

  return (
    <C.Provider value={{ user, setUser, unread, refreshUnread, toast, demo, logout }}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </C.Provider>
  );
}
