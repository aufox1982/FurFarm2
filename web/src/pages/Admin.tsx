import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ROLES, SPECIES, SUBSYSTEMS, type CalcParams, type Role, type SettingsResponse, type Species, type Subsystem, type User, type UserInput } from '@plem/shared';
import { get, post, put } from '../api';
import { useSession } from '../session';
import { ErrorMsg, Field, Form } from '../components/ui';

export function UsersPage() {
  const [rows, setRows] = useState<User[]>([]); const [cur, setCur] = useState<number | null>(null); const [error, setError] = useState('');
  const nav = useNavigate();
  useEffect(() => { get<User[]>('/admin/users').then(setRows).catch((e) => setError(e.message)); }, []);
  return (
    <Form title="Пользователи" commands={<><button className="b def" onClick={() => nav('/admin/users/new')}>Создать</button>
      <button className="b" disabled={!cur} onClick={() => nav(`/admin/users/${cur}`)}>Изменить</button></>}>
      <ErrorMsg error={error} />
      <div className="tblw"><table className="t">
        <thead><tr><th>Полное имя</th><th>Логин</th><th>Роль</th><th>Вид зверя</th><th>Бригада</th><th>Подсистемы</th><th>Вход</th></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id} className={'r' + (cur === u.id ? ' cur' : '')} onClick={() => setCur(u.id)} onDoubleClick={() => nav(`/admin/users/${u.id}`)}>
            <td>{u.fullName}</td><td>{u.login}</td><td>{u.role}</td><td>{u.species || 'Все'}</td><td>{u.brigade ?? '—'}</td>
            <td>{u.subsystems.map((s) => SUBSYSTEMS.find((x) => x.key === s)?.title.split(' ')[0]).join(', ')}</td>
            <td>{u.blocked ? <b style={{ color: 'var(--bad)' }}>запрещён</b> : 'разрешён'}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <p className="hint">Двойной щелчок — открыть карточку. Пользователи хранятся в служебной базе приложения.</p>
    </Form>
  );
}

export function UserCard() {
  const { id = 'new' } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate(); const s = useSession();
  const [u, setU] = useState<UserInput>({ login: '', fullName: '', role: 'Зверовод', species: 'Лисица', brigade: null, subsystems: ['arm'], blocked: false });
  const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [temp, setTemp] = useState('');
  useEffect(() => {
    if (isNew) return;
    get<User[]>('/admin/users').then((l) => { const x = l.find((y) => y.id === Number(id)); if (x) setU({ ...x }); }).catch((e) => setError(e.message));
  }, [id, isNew]);
  const admin = u.role === 'Администратор';
  const save = async (close: boolean) => {
    if (!u.fullName.trim() || !u.login.trim()) return setError('Заполните полное имя и имя для входа');
    try {
      const body = { ...u, ...(password ? { password } : {}) };
      if (isNew) {
        const r = await post<{ user: User; temporaryPassword?: string }>('/admin/users', body);
        if (r.temporaryPassword) { setTemp(r.temporaryPassword); s.toast('Пользователь создан'); nav(`/admin/users/${r.user.id}`, { replace: true }); return; }
      } else await put(`/admin/users/${id}`, body);
      s.toast('Пользователь записан'); setError('');
      if (close) nav('/admin/users');
    } catch (e) { setError((e as Error).message); }
  };
  const reset = async () => { const r = await post<{ temporaryPassword: string }>(`/admin/users/${id}/reset-password`); setTemp(r.temporaryPassword); };
  return (
    <Form title={isNew ? 'Пользователь (создание)' : `${u.fullName} (Пользователь)`} commands={<>
      <button className="b def" onClick={() => save(true)}>Записать и закрыть</button><button className="b" onClick={() => save(false)}>Записать</button>
      {!isNew && <button className="b" onClick={reset}>Сбросить пароль</button>}</>}>
      <ErrorMsg error={error} />
      {temp && <div className="msg info">Временный пароль: <b>{temp}</b> — передайте пользователю, при входе он задаст свой.</div>}
      <div className="cols2">
        <div className="grp">
          <Field label="Полное имя"><input className="i" value={u.fullName} onChange={(e) => setU({ ...u, fullName: e.target.value })} /></Field>
          <Field label="Имя для входа"><input className="i" value={u.login} onChange={(e) => setU({ ...u, login: e.target.value })} /></Field>
          <Field label={isNew ? 'Пароль (пусто — временный)' : 'Новый пароль'}><input className="i" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <label className="ck"><input type="checkbox" checked={u.blocked} onChange={(e) => setU({ ...u, blocked: e.target.checked })} /> Вход в программу запрещён</label>
        </div>
        <div className="grp">
          <Field label="Роль"><select className="i" value={u.role} onChange={(e) => setU({ ...u, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Вид зверя"><select className="i" disabled={admin} value={admin ? '' : u.species || ''} onChange={(e) => setU({ ...u, species: (e.target.value || null) as Species | null })}>
            <option value="">Все (выбор при входе)</option>{SPECIES.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Бригада"><input className="i" inputMode="numeric" value={u.brigade ?? ''} onChange={(e) => setU({ ...u, brigade: e.target.value ? Number(e.target.value) : null })} /></Field>
        </div>
      </div>
      <div className="grp box"><div className="gt">Доступные подсистемы</div>
        <div className="cols2">{SUBSYSTEMS.map((x) => (
          <label key={x.key} className="ck"><input type="checkbox" checked={u.subsystems.includes(x.key)}
            onChange={(e) => setU({ ...u, subsystems: e.target.checked ? [...u.subsystems, x.key] : u.subsystems.filter((y: Subsystem) => y !== x.key) })} /> {x.title}</label>
        ))}</div>
      </div>
      <p className="hint">Зверовод работает только со своим видом; администратор выбирает вид при входе.</p>
    </Form>
  );
}

export function SettingsPage() {
  const s = useSession();
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [params, setParams] = useState<CalcParams[]>([]);
  const [test, setTest] = useState(''); const [error, setError] = useState('');
  useEffect(() => { get<SettingsResponse>('/admin/settings').then((d) => { setData(d); setParams(d.calcParams); }).catch((e) => setError(e.message)); }, []);
  const save = async () => { try { await put('/admin/settings/calc-params', params); s.toast('Параметры расчёта записаны'); } catch (e) { setError((e as Error).message); } };
  const check = async () => { const r = await post<{ ok: boolean; message: string }>('/admin/settings/test-farm-db'); setTest((r.ok ? '✔ ' : '✖ ') + r.message); };
  return (
    <Form title="Подключение и параметры расчёта" commands={<><button className="b def" onClick={save}>Записать параметры</button><button className="b" onClick={check}>Проверить подключение к farm_data</button></>}>
      <ErrorMsg error={error} />
      {data && <div className="grp box"><div className="gt">Учётная база farm_data</div>
        <Field label="Режим"><input className="i" readOnly value={data.farmDb.mode === 'mssql' ? 'MS SQL Server' : 'Демо-данные'} /></Field>
        <Field label="Сервер / база"><input className="i" readOnly value={`${data.farmDb.server} / ${data.farmDb.database}`} /></Field>
        <Field label="Текущий год"><input className="i" readOnly value={data.currentYear} /></Field>
        {test && <div className="msg info">{test}</div>}
        <p className="hint">Строка подключения задаётся в переменных окружения сервера (.env) и не передаётся в браузер.</p>
      </div>}
      <div className="grp box"><div className="gt">Параметры расчёта показателей «за все годы»</div>
        <p className="hint">За все годы = итоги на год + показатели каждого года с начала учёта. Пример: лисица — итоги на 2025 + 2026 + 2027…</p>
        <div className="tblw"><table className="t"><thead><tr><th>Вид зверя</th><th className="n">Начало учёта</th><th className="n">Итоги на год</th></tr></thead>
          <tbody>{params.map((p, i) => (
            <tr key={p.species}><td>{p.species}</td>
              <td className="n"><input className="i" value={p.startYear} onChange={(e) => setParams(params.map((x, j) => (j === i ? { ...x, startYear: Number(e.target.value) || 0 } : x)))} /></td>
              <td className="n"><input className="i" value={p.totalsYear} onChange={(e) => setParams(params.map((x, j) => (j === i ? { ...x, totalsYear: Number(e.target.value) || 0 } : x)))} /></td></tr>
          ))}</tbody></table></div>
      </div>
    </Form>
  );
}
