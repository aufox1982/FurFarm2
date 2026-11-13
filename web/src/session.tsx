import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { MeResponse, Species, Subsystem, User } from '@plem/shared';
import { get, getToken, post, setToken } from './api';

interface Toast { title: string; detail?: string }
interface Session {
  user: User | null;
  species: Species | null;
  ready: boolean;
  can: (s: Subsystem) => boolean;
  isAdmin: boolean;
  signIn: (token: string, user: User, species: Species | null, remember: boolean) => void;
  chooseSpecies: (s: Species) => Promise<void>;
  signOut: () => void;
  toast: (title: string, detail?: string) => void;
  toastState: Toast | null;
}
const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [species, setSpecies] = useState<Species | null>(null);
  const [ready, setReady] = useState(false);
  const [toastState, setToast] = useState<Toast | null>(null);
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    if (!getToken()) { setReady(true); return; }
    get<MeResponse>('/auth/me').then((m) => { setUser(m.user); setSpecies(m.species); }).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    const out = () => { setUser(null); setSpecies(null); };
    window.addEventListener('plem:logout', out);
    return () => window.removeEventListener('plem:logout', out);
  }, []);

  const toast = useCallback((title: string, detail?: string) => {
    setToast({ title, detail });
    window.setTimeout(() => setToast((t) => (t && t.title === title ? null : t)), 3500);
  }, []);

  const value: Session = {
    user, species, ready, toastState, toast,
    isAdmin: user?.role === 'Администратор',
    can: (s) => !!user && (user.subsystems.includes(s) || user.role === 'Администратор'),
    signIn: (token, u, sp, rem) => { setToken(token, rem); setRemember(rem); setUser(u); setSpecies(sp); },
    chooseSpecies: async (s) => {
      const r = await post<{ token: string; species: Species }>('/auth/species', { species: s });
      setToken(r.token, remember); setSpecies(r.species);
    },
    signOut: () => { setToken(null); setUser(null); setSpecies(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
