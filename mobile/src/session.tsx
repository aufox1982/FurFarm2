import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { MeResponse, Species, User } from '@plem/shared';
import { get, loadStored, post, setToken, setUnauthorizedHandler } from './api';

interface Session {
  ready: boolean; user: User | null; species: Species | null;
  signIn: (token: string, user: User, species: Species | null, remember: boolean) => Promise<void>;
  chooseSpecies: (s: Species) => Promise<void>;
  signOut: () => Promise<void>;
}
const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [species, setSpecies] = useState<Species | null>(null);
  const [remember, setRemember] = useState(true);
  useEffect(() => {
    setUnauthorizedHandler(() => { setUser(null); setSpecies(null); });
    loadStored().then(async ({ token }) => {
      if (!token) return;
      await setToken(token);
      const me = await get<MeResponse>('/auth/me');
      setUser(me.user); setSpecies(me.species);
    }).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);
  const value: Session = {
    ready, user, species,
    signIn: async (token, u, sp, rem) => { await setToken(token, rem); setRemember(rem); setUser(u); setSpecies(sp); },
    chooseSpecies: async (sp) => { const r = await post<{ token: string; species: Species }>('/auth/species', { species: sp }); await setToken(r.token, remember); setSpecies(r.species); },
    signOut: async () => { await setToken(null); setUser(null); setSpecies(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
