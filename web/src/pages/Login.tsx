import { useEffect, useState } from 'react';
import { SPECIES, type LoginResponse, type Species } from '@plem/shared';
import { get, post } from '../api';
import { useSession } from '../session';
import { ErrorMsg, Field } from '../components/ui';
import { VersionBadge } from '../components/Shell';

export function Login() {
  const s = useSession();
  const [logins, setLogins] = useState<{ login: string; fullName: string }[]>([]);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { get<{ login: string; fullName: string }[]>('/auth/logins').then((l) => { setLogins(l); if (l[0]) setLogin(l[0].login); }).catch((e) => setError(e.message)); }, []);
  const submit = async () => {
    setBusy(true); setError('');
    try {
      const r = await post<LoginResponse>('/auth/login', { login, password });
      s.signIn(r.token, r.user, r.species, remember);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="login-bg">
      <form className="auth" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="ah"><span className="logo">ПП</span>Племенная программа<VersionBadge /></div>
        <div className="ab">
          <Field label="Пользователь">
            <select className="i" value={login} onChange={(e) => setLogin(e.target.value)}>
              {logins.map((l) => <option key={l.login} value={l.login}>{l.fullName} ({l.login})</option>)}
            </select>
          </Field>
          <Field label="Пароль"><input className="i" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <label className="ck"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Запомнить меня на этом устройстве</label>
          <ErrorMsg error={error} />
        </div>
        <div className="af"><button className="b def" disabled={busy || !password}>Войти</button></div>
      </form>
    </div>
  );
}

/** Администратор выбирает вид зверя — одновременно работает с одним видом */
export function ChooseSpecies() {
  const s = useSession();
  const [sp, setSp] = useState<Species>('Лисица');
  const [error, setError] = useState('');
  return (
    <div className="login-bg">
      <div className="auth">
        <div className="ah">Выбор вида зверя</div>
        <div className="ab">
          <p className="hint">Администратор работает одновременно только с одним видом зверя.</p>
          <Field label="Вид зверя"><select className="i" value={sp} onChange={(e) => setSp(e.target.value as Species)}>{SPECIES.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <ErrorMsg error={error} />
        </div>
        <div className="af">
          <button className="b def" onClick={() => s.chooseSpecies(sp).catch((e) => setError(e.message))}>OK</button>
          <button className="b" onClick={s.signOut}>Отмена</button>
        </div>
      </div>
    </div>
  );
}
