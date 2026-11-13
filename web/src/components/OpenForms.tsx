/** Панель открытых форм (как вкладки в 1С «Такси») */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';

interface OpenForm { path: string; title: string }
interface Ctx { forms: OpenForm[]; setTitle: (path: string, title: string) => void; close: (path: string, current: string, nav: NavigateFunction) => void }
const C = createContext<Ctx>(null as unknown as Ctx);

export function OpenFormsProvider({ children }: { children: ReactNode }) {
  const [forms, setForms] = useState<OpenForm[]>([]);
  const setTitle = (path: string, title: string) => setForms((f) => {
    const i = f.findIndex((x) => x.path === path);
    if (i >= 0) { if (f[i].title === title) return f; const n = [...f]; n[i] = { path, title }; return n; }
    return [...f, { path, title }];
  });
  const close = (path: string, current: string, nav: NavigateFunction) => {
    setForms((f) => {
      const i = f.findIndex((x) => x.path === path);
      const rest = f.filter((x) => x.path !== path);
      if (path === current) nav(rest[Math.max(0, i - 1)]?.path || '/');
      return rest;
    });
  };
  return <C.Provider value={{ forms, setTitle, close }}>{children}</C.Provider>;
}

export function useOpenForms(title?: string) {
  const ctx = useContext(C);
  const loc = useLocation();
  const path = loc.pathname + loc.search;
  useEffect(() => { if (title && loc.pathname !== '/') ctx.setTitle(path, title); }, [title, path]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...ctx, closeCurrent: (nav: NavigateFunction) => ctx.close(path, path, nav) };
}

export function OpenFormsBar() {
  const { forms, close } = useContext(C);
  const loc = useLocation();
  const nav = useNavigate();
  const cur = loc.pathname + loc.search;
  return (
    <div className="wtabs" role="tablist">
      <Link to="/" className={cur === '/' ? 'on' : ''}><span className="t">Начальная страница</span></Link>
      {forms.map((f) => (
        <Link key={f.path} to={f.path} className={cur === f.path ? 'on' : ''}>
          <span className="t">{f.title}</span>
          <button className="x" title="Закрыть" onClick={(e) => { e.preventDefault(); close(f.path, cur, nav); }}>✕</button>
        </Link>
      ))}
    </div>
  );
}
