import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { APP_VERSION, SPECIES, type Species, type Subsystem } from '@plem/shared';
import { get } from '../api';
import { useSession } from '../session';
import { OpenFormsBar } from './OpenForms';

export const ICONS: Record<string, ReactNode> = {
  home: <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 11l9-7 9 7M5 9.5V20h14V9.5" /></svg>,
  arm: <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="6" y="2.5" width="12" height="19" rx="2" /><path d="M10 18.5h4" /></svg>,
  sel: <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>,
  breed: <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="5" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M12 7.5v4M12 11.5l-5 4.5M12 11.5l5 4.5" /></svg>,
  admin: <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></svg>,
};

const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString('ru', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/** Версия сборки: web-клиент и сервер; при расхождении — предупреждение (не обновлён один из контейнеров) */
export function VersionBadge() {
  const [srv, setSrv] = useState<{ version?: string; startedAt?: string } | null>(null);
  useEffect(() => { get<{ version: string; startedAt: string }>('/health').then(setSrv).catch(() => setSrv(null)); }, []);
  const mismatch = !!srv?.version && srv.version !== APP_VERSION;
  const title = `Web-клиент: v${APP_VERSION}, сборка ${fmt(__BUILD_TIME__)}\nСервер: ${srv?.version ? `v${srv.version}, запущен ${fmt(srv.startedAt)}` : 'нет связи'}`;
  return <span className={'ver' + (mismatch ? ' warn' : '')} title={title}>v{APP_VERSION}{mismatch && ` · сервер v${srv!.version}`}</span>;
}

/** Панели функций разделов */
export const FUNCTION_PANELS: Record<Subsystem, { title: string; groups: [string, [string, string][]][] }> = {
  arm: { title: 'АРМ Зверовода', groups: [['Оперативный ввод', [['Поиск зверя', '/arm/search'], ['Картотека животных', '/arm/animals']]], ['Сервис', [['Сменить пароль', '/password']]]] },
  sel: { title: 'Отбор зверей', groups: [
    ['Основное стадо', [['Самки', '/sel/herd/F'], ['Самцы', '/sel/herd/M'], ['Расчёт показателей воспроизводства', '/sel/calc'], ['Отбор самок основного стада', '/sel/run/F'], ['Отбор самцов основного стада', '/sel/run/M']]],
    ['Молодняк', [['Молодняк', '/sel/young'], ['Предварительный отбор молодняка', '/sel/run/YP'], ['Окончательный отбор молодняка', '/sel/run/YF']]],
    ['Справочники', [['Справочник отборов', '/sel/history'], ['Значения фильтров отбора', '/sel/dictionaries'], ['Племенные статусы', '/sel/statuses']]],
  ] },
  breed: { title: 'Селекция', groups: [] },
  admin: { title: 'Администрирование', groups: [['Пользователи', [['Пользователи', '/admin/users']]], ['Настройки', [['Подключение и параметры расчёта', '/admin/settings']]]] },
};
const SECTIONS: { key: 'home' | Subsystem; title: string }[] = [
  { key: 'home', title: 'Начальная страница' }, { key: 'arm', title: 'АРМ Зверовода' }, { key: 'sel', title: 'Отбор зверей' },
  { key: 'breed', title: 'Селекция' }, { key: 'admin', title: 'Администрирование' },
];

export function Shell({ children, showSql }: { children: ReactNode; showSql: boolean }) {
  const s = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  const [panel, setPanel] = useState<Subsystem | null>(null);
  const [menu, setMenu] = useState(false);
  const current = loc.pathname.split('/')[1] || 'home';
  const sectionOf = current === 'password' ? 'arm' : current;

  const openSection = (k: 'home' | Subsystem) => {
    setMenu(false);
    if (k === 'home') { setPanel(null); nav('/'); return; }
    if (k === 'breed') { setPanel(null); nav('/breed'); return; }
    setPanel(panel === k ? null : k);
  };
  return (
    <div className={'app' + (showSql ? ' showsql' : '')}>
      <div className="tc-head">
        <button className="ib burger" aria-label="Разделы" onClick={() => setMenu(!menu)}>☰</button>
        <span className="logo">ПП</span><span className="ttl">Племенная программа</span><VersionBadge /><span className="sp" />
        {s.isAdmin
          ? <select aria-label="Вид зверя" value={s.species || ''} onChange={async (e) => { await s.chooseSpecies(e.target.value as Species); s.toast('Вид зверя: ' + e.target.value); nav('/'); }}>
              {SPECIES.map((x) => <option key={x}>{x}</option>)}
            </select>
          : <span className="hint">Вид: {s.species}</span>}
        <span className="usr">{s.user?.fullName}</span>
        <button className="ib" onClick={s.signOut}>Выход</button>
      </div>
      <div className="tc-body">
        <nav className={'secs' + (menu ? ' open' : '')}>
          {SECTIONS.map((x) => {
            const allowed = x.key === 'home' || s.can(x.key);
            return (
              <button key={x.key} disabled={!allowed} title={allowed ? '' : `Нет доступа для роли «${s.user?.role}»`}
                aria-current={(panel || sectionOf) === x.key} onClick={() => openSection(x.key)}>
                {ICONS[x.key]}{x.title}
              </button>
            );
          })}
        </nav>
        <div className="work">
          <OpenFormsBar />
          <div className="formwrap" onClick={() => setPanel(null)}>{children}</div>
          {panel && (
            <div className="fpanel">
              <h3>{FUNCTION_PANELS[panel].title}</h3>
              <div className="cols">
                {FUNCTION_PANELS[panel].groups.map(([g, items]) => (
                  <div key={g}><h4>{g}</h4>{items.map(([t, to]) => <Link key={to} to={to} onClick={() => setPanel(null)}>{t}</Link>)}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {s.toastState && <div className="toast" role="status"><b>{s.toastState.title}</b>{s.toastState.detail}</div>}
    </div>
  );
}
