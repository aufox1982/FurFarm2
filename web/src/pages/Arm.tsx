/** АРМ Зверовода: поиск, карточка, гон, щенение, цвет помёта, бонитировка, картотека, смена пароля */
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SUBSYSTEMS, whelpCode, type Animal, type AnimalCard, type Appraisal, type Covering, type LitterColor, type Whelping } from '@plem/shared';
import { get, patch, post, put } from '../api';
import { useSession } from '../session';
import { ICONS } from '../components/Shell';
import { Badge, ErrorMsg, Field, Form, Kpi, ScanDialog, num } from '../components/ui';

const GROUP: Record<Animal['group'], string> = { female: 'Самка', male: 'Самец', young: 'Молодняк' };
const SUB_LINKS: Record<string, string> = { arm: '/arm/search', sel: '/sel/run/F', breed: '/breed', admin: '/admin/users' };

function useCard(id: string) {
  const [card, setCard] = useState<AnimalCard | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => { get<AnimalCard>(`/animals/${id}`).then(setCard).catch((e) => setError(e.message)); }, [id]);
  useEffect(reload, [reload]);
  return { card, error, reload };
}

function SearchBox() {
  const nav = useNavigate();
  const s = useSession();
  const [id, setId] = useState('');
  const [error, setError] = useState('');
  const [scan, setScan] = useState(false);
  const open = async (v: string) => {
    setScan(false); setId(v); setError('');
    if (!v) return setError('Введите ID животного');
    try { await get(`/animals/${v}`); nav(`/arm/animal/${v}`); } catch (e) { setError((e as Error).message); }
  };
  return (
    <>
      <Field label="ID животного" sql="FarmAnimals.ID">
        <input className="i big" inputMode="numeric" placeholder="1150004" value={id} onChange={(e) => setId(e.target.value.trim())} onKeyDown={(e) => e.key === 'Enter' && open(id)} />
      </Field>
      <div className="bigbtns"><button className="b" onClick={() => setScan(true)}>Сканировать QR</button><button className="b def" onClick={() => open(id)}>Далее</button></div>
      <ErrorMsg error={error} />
      <p className="hint">Вид зверя: <b>{s.species}</b>{s.isAdmin ? ' — администратор меняет вид в шапке' : ' — закреплён в настройках пользователя'}.</p>
      {scan && <ScanDialog onResult={open} onClose={() => setScan(false)} />}
    </>
  );
}

export function Home() {
  const s = useSession();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    if (!s.can('arm')) return;
    get<Animal[]>('/animals').then((l) => setCounts({ female: l.filter((a) => a.group === 'female').length, male: l.filter((a) => a.group === 'male').length, young: l.filter((a) => a.group === 'young').length })).catch(() => setCounts(null));
  }, [s.species]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mf">
      <div className="grp"><div className="gt">Подсистемы</div>
        <div className="tiles">
          {SUBSYSTEMS.map((x) => s.can(x.key)
            ? <Link key={x.key} className="tile" to={SUB_LINKS[x.key]}>{ICONS[x.key]}<span><b>{x.title}</b><small>{x.description}</small></span></Link>
            : <div key={x.key} className="tile off" title="Нет доступа для вашей роли">{ICONS[x.key]}<span><b>{x.title}</b><small>Нет доступа для вашей роли</small></span></div>)}
        </div>
      </div>
      <div className="home">
        {s.can('arm') && <div className="grp box"><div className="gt">Поиск зверя</div><SearchBox /></div>}
        {counts && <div className="grp box"><div className="gt">Стадо · {s.species}</div>
          <div className="kpis"><Kpi value={counts.female} label="самок" /><Kpi value={counts.male} label="самцов" /><Kpi value={counts.young} label="молодняк" /></div></div>}
      </div>
    </div>
  );
}

export function Search() {
  return <Form title="Поиск зверя"><SearchBox /></Form>;
}

export function AnimalPage() {
  const { id = '' } = useParams();
  const { card, error } = useCard(id);
  const s = useSession();
  const [shed, setShed] = useState(''); const [cage, setCage] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (card) { setShed(card.animal.shed); setCage(card.animal.cage); } }, [card]);
  if (error) return <Form title={`Животное ${id}`}><ErrorMsg error={error} /></Form>;
  if (!card) return <Form title={`Животное ${id}`}><p className="hint">Загрузка…</p></Form>;
  const a = card.animal;
  const save = async () => {
    try { await patch(`/animals/${id}/location`, { shed, cage }); s.toast('Данные сохранены', 'dbo.FarmAnimals: NumberShed, NumberCage'); setErr(''); } catch (e) { setErr((e as Error).message); }
  };
  const w = card.record?.whelping;
  return (
    <Form title={`${a.id} (${GROUP[a.group]})`} commands={<button className="b def" onClick={save}>Сохранить данные</button>}>
      <ErrorMsg error={err} />
      <div className="cols2">
        <div className="grp">
          <Field label="ID" sql="ID"><input className="i" readOnly value={a.id} /></Field>
          <Field label="Вид" sql="TypeOfBeast"><input className="i" readOnly value={a.species} /></Field>
          <Field label="Пол" sql="SexOfBeast"><input className="i" readOnly value={(a.sex === 'F' ? 'Самка' : 'Самец') + (a.group === 'young' ? ' (молодняк)' : '')} /></Field>
          <Field label="Бригада" sql="Brigade"><input className="i" readOnly value={a.brigade ?? ''} /></Field>
        </div>
        <div className="grp">
          <Field label="№ шеда" sql="NumberShed"><input className="i" inputMode="numeric" value={shed} onChange={(e) => setShed(e.target.value)} /></Field>
          <Field label="№ клетки" sql="NumberCage"><input className="i" inputMode="numeric" value={cage} onChange={(e) => setCage(e.target.value)} /></Field>
          {a.group !== 'young' && <Field label="Плем. статус" sql="TribalStatusReproductionShort"><div><Badge code={a.status} /></div></Field>}
          <Field label="Цв. тип / происх." sql="Color, Origin"><input className="i" readOnly value={`${a.color} / ${a.origin}`} /></Field>
        </div>
      </div>
      <div className="grp"><div className="gt">Действия</div>
        <div className="bigbtns">
          {a.group !== 'young' && <Link className="b def" to={`/arm/animal/${id}/rut`}>Гон</Link>}
          {a.group === 'female' && <><Link className="b def" to={`/arm/animal/${id}/whelp`}>Щенение</Link><Link className="b" to={`/arm/animal/${id}/colors`}>Цвет помёта</Link></>}
          {a.group === 'young' && <Link className="b def" to={`/arm/animal/${id}/appraisal`}>Бонитировка</Link>}
        </div>
      </div>
      {a.group !== 'young' && <div className="grp"><div className="gt">{card.year} год</div>
        <p className="hint">Покрытий: {card.record?.coverings.length || 0}{a.group === 'female' && <> · Щенение: {w?.date ? `${w.date.split('-').reverse().join('.')}, шифр «${card.whelpCode}», всего ${w.live + w.dead}` : 'нет'}</>}</p></div>}
    </Form>
  );
}

export function RutPage() {
  const { id = '' } = useParams();
  const { card, error } = useCard(id);
  const nav = useNavigate(); const s = useSession();
  const [list, setList] = useState<Covering[]>([]);
  const [err, setErr] = useState(''); const [scanIdx, setScanIdx] = useState<number | null>(null);
  useEffect(() => { if (card) setList(card.record?.coverings.length ? card.record.coverings : [{ mate: '', date: '' }]); }, [card]);
  if (error) return <Form title="Гон"><ErrorMsg error={error} /></Form>;
  if (!card) return <Form title="Гон"><p className="hint">Загрузка…</p></Form>;
  const female = card.animal.group === 'female';
  const upd = (i: number, k: keyof Covering, v: string) => setList(list.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const save = async () => {
    const rows = list.filter((c) => c.mate || c.date);
    if (rows.some((c) => !c.mate || !c.date)) return setErr('Заполните номер и дату в каждой строке');
    try { await put(`/animals/${id}/coverings`, { coverings: rows }); s.toast(`Гон записан: ${rows.length} покрыт.`, 'dbo.FarmYears: Dad1–3, Date1–10'); nav(`/arm/animal/${id}`); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Form title={`Гон: ${female ? 'самка' : 'самец'} ${id}`} commands={<>
      <button className="b def" onClick={save}>Сохранить</button>
      <button className="b" disabled={list.length >= 10} onClick={() => setList([...list, { mate: '', date: new Date().toISOString().slice(0, 10) }])}>Добавить</button>
    </>}>
      <p className="hint">{female ? 'Пишется в годовую запись самки: Dad1–Dad3, Date1…Date10.' : 'Покрытие пишется в годовые записи указанных самок.'} Не более 10 покрытий ({list.length}/10).</p>
      <div className="grp">
        {list.map((c, i) => (
          <div className="cov" key={i}><span className="no">{i + 1}</span>
            <div className="inl"><input className="i" inputMode="numeric" placeholder={female ? '№ самца' : '№ самки'} value={c.mate} onChange={(e) => upd(i, 'mate', e.target.value.trim())} />
              <button className="b" title="Сканировать QR" onClick={() => setScanIdx(i)}>QR</button></div>
            <input className="i dt" type="date" value={c.date} onChange={(e) => upd(i, 'date', e.target.value)} />
            <button className="b" title="Удалить строку" onClick={() => setList(list.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
      </div>
      <ErrorMsg error={err} />
      {scanIdx !== null && <ScanDialog onClose={() => setScanIdx(null)} onResult={(v) => { setList(list.map((c, j) => (j === scanIdx ? { mate: v, date: c.date || new Date().toISOString().slice(0, 10) } : c))); setScanIdx(null); }} />}
    </Form>
  );
}

const WH: [keyof Whelping, string, string][] = [['live', 'Жив', 'Live'], ['dead', 'Мертв', 'Dead'], ['fell', 'Пало', 'Fell'], ['hookedUp', 'Подсажено', 'HookedUp'], ['droppedOff', 'Отсажено', 'DroppedOff'], ['male', '♂ Мальчиков', 'Male'], ['female', '♀ Девочек', 'Female']];
export function WhelpPage() {
  const { id = '' } = useParams();
  const { card, error } = useCard(id);
  const s = useSession();
  const [w, setW] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!card) return;
    const x = card.record?.whelping;
    setW({ date: x?.date || new Date().toISOString().slice(0, 10), ...Object.fromEntries(WH.map(([k]) => [k, x ? String(x[k] ?? '') : ''])) });
  }, [card]);
  if (error) return <Form title="Щенение"><ErrorMsg error={error} /></Form>;
  if (!card) return <Form title="Щенение"><p className="hint">Загрузка…</p></Form>;
  const n = (k: string) => Number(w[k] || 0);
  const wh: Whelping = { date: w.date, live: n('live'), dead: n('dead'), fell: n('fell'), hookedUp: n('hookedUp'), droppedOff: n('droppedOff'), male: n('male'), female: n('female') };
  const save = async () => {
    if (!w.date) return setErr('Укажите дату щенения');
    try { const r = await put<{ whelpCode: string }>(`/animals/${id}/whelping`, { whelping: wh }); setErr(''); s.toast(`Щенение записано, шифр «${r.whelpCode}»`, 'dbo.FarmYears: Date11, Live, Dead, Fell, HookedUp, DroppedOff, Total'); } catch (e) { setErr((e as Error).message); }
  };
  const field = ([k, l, sql]: (typeof WH)[number]) => (
    <Field key={k} label={l} sql={sql}><input className="i" inputMode="numeric" pattern="[0-9]*" value={w[k] ?? ''} onChange={(e) => setW({ ...w, [k]: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></Field>
  );
  return (
    <Form title={`Щенение: самка ${id}`} commands={<><button className="b def" onClick={save}>Сохранить данные</button><Link className="b" to={`/arm/animal/${id}/colors`}>Цвет</Link></>}>
      <div className="cols2">
        <div className="grp"><Field label="Дата щенения" sql="Date11"><input className="i" type="date" value={w.date || ''} onChange={(e) => setW({ ...w, date: e.target.value })} /></Field>{WH.slice(0, 5).map(field)}</div>
        <div className="grp">{WH.slice(5).map(field)}
          <Field label="Всего (авто)" sql="Total"><div className="total">{wh.live + wh.dead}</div></Field>
          <Field label="Шифр щенения"><div><b>{whelpCode(wh)}</b> <span className="hint">вычисляется: б — благополучное, н — НБР, а — аборт, п — пустая</span></div></Field>
        </div>
      </div>
      <ErrorMsg error={err} />
    </Form>
  );
}

export function ColorsPage() {
  const { id = '' } = useParams();
  const { card, error } = useCard(id);
  const nav = useNavigate(); const s = useSession();
  const [rows, setRows] = useState<{ m: string; f: string; c: string }[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!card) return;
    const c = card.record?.colors || [];
    const w = card.record?.whelping;
    setRows(c.length ? c.map((x) => ({ m: String(x.male ?? ''), f: String(x.female ?? ''), c: x.color })) : [{ m: w ? String(w.male) : '', f: w ? String(w.female) : '', c: '' }]);
  }, [card]);
  if (error) return <Form title="Цвет помёта"><ErrorMsg error={error} /></Form>;
  const save = async () => {
    const colors: LitterColor[] = rows.map((r) => ({ male: num(r.m), female: num(r.f), color: r.c.trim() }));
    try { await put(`/animals/${id}/colors`, { colors }); s.toast('Цвет помёта записан', 'dbo.FarmYears: Male…ColorThird'); nav(-1); } catch (e) { setErr((e as Error).message); }
  };
  const sqls = [['Male', 'Female', 'ColorFirst'], ['Male2', 'Female2', 'ColorSecond'], ['Male3', 'Female3', 'ColorThird']];
  return (
    <Form title={`Цвет помёта: самка ${id}`} commands={<><button className="b def" onClick={save}>Сохранить данные</button>
      <button className="b" disabled={rows.length >= 3} onClick={() => setRows([...rows, { m: '', f: '', c: '' }])}>+ Добавить</button>
      <button className="b" onClick={() => nav(-1)}>Назад (без сохранения)</button></>}>
      <div className="grp">
        {rows.map((r, i) => (
          <div className="colr" key={i}>
            <div><label className="hint">♂ <span className="sqlf">{sqls[i][0]}</span></label><input className="i" inputMode="numeric" value={r.m} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, m: e.target.value } : x)))} /></div>
            <div><label className="hint">♀ <span className="sqlf">{sqls[i][1]}</span></label><input className="i" inputMode="numeric" value={r.f} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, f: e.target.value } : x)))} /></div>
            <div className="cc"><label className="hint">Цвет (с, ч, сч…) <span className="sqlf">{sqls[i][2]}</span></label><input className="i" value={r.c} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, c: e.target.value } : x)))} /></div>
            {i ? <button className="b" title="Удалить строку" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button> : <span />}
          </div>
        ))}
      </div>
      <p className="hint">Не более 3 строк ({rows.length}/3).</p>
      <ErrorMsg error={err} />
    </Form>
  );
}

const APF: [keyof Appraisal, string, string, boolean][] = [
  ['weight', 'Вес, кг', 'AppraisalSizeWeight', true], ['length', 'Длина, см', 'AppraisalSizeLength', true], ['cls', 'Класс', 'AppraisalClass', true], ['quality', 'Качество', 'AppraisalQuality', true],
  ['colorMain', 'Цвет', 'AppraisalColorMain', false], ['tone', 'Тон', 'AppaisalColorTone', false], ['hue', 'Оттенок', 'AppraisalColor', false],
  ['extra1', 'Доп. 1', 'AppraisalExtra1', false], ['extra2', 'Доп. 2', 'AppraisalExtra2', false], ['extra3', 'Доп. 3', 'AppraisalExtra3', false], ['extra4', 'Доп. 4', 'AppraisalExtra4', false], ['extra5', 'Доп. 5', 'AppraisalExtra5', false],
];
export function AppraisalPage() {
  const { id = '' } = useParams();
  const { card, error } = useCard(id);
  const nav = useNavigate(); const s = useSession();
  const [ap, setAp] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  useEffect(() => { if (card) setAp(Object.fromEntries(APF.map(([k]) => [k, String(card.animal.appraisal[k] ?? '')]))); }, [card]);
  if (error) return <Form title="Бонитировка"><ErrorMsg error={error} /></Form>;
  const save = async () => {
    const appraisal = Object.fromEntries(APF.map(([k, , , isNum]) => [k, isNum ? num(ap[k] || '') : (ap[k] || '').trim()]));
    try { await put(`/animals/${id}/appraisal`, { appraisal }); s.toast('Бонитировка записана', 'dbo.FarmAnimals: Appraisal*'); nav(-1); } catch (e) { setErr((e as Error).message); }
  };
  const f = ([k, l, sql, isNum]: (typeof APF)[number]) => <Field key={k} label={l} sql={sql}><input className="i" inputMode={isNum ? 'decimal' : 'text'} value={ap[k] ?? ''} onChange={(e) => setAp({ ...ap, [k]: e.target.value })} /></Field>;
  return (
    <Form title={`Бонитировка: ${id}`} commands={<button className="b def" onClick={save}>Сохранить данные</button>}>
      <div className="cols2">
        <div className="grp"><div className="gt">Размер и качество</div>{APF.slice(0, 4).map(f)}<div className="gt">Окрас</div>{APF.slice(4, 7).map(f)}</div>
        <div className="grp"><div className="gt">Дополнительные признаки</div>{APF.slice(7).map(f)}</div>
      </div>
      <ErrorMsg error={err} />
    </Form>
  );
}

export function AnimalsList() {
  const [group, setGroup] = useState(''); const [brigade, setBrigade] = useState('');
  const [rows, setRows] = useState<Animal[]>([]); const [error, setError] = useState('');
  const nav = useNavigate();
  useEffect(() => {
    const q = new URLSearchParams({ ...(group ? { group } : {}), ...(brigade ? { brigade } : {}) });
    get<Animal[]>(`/animals?${q}`).then(setRows).catch((e) => setError(e.message));
  }, [group, brigade]);
  return (
    <Form title="Картотека животных">
      <div className="cols3">
        <Field label="Группа"><select className="i" value={group} onChange={(e) => setGroup(e.target.value)}><option value="">Все</option><option value="female">Самки</option><option value="male">Самцы</option><option value="young">Молодняк</option></select></Field>
        <Field label="Бригада"><input className="i" inputMode="numeric" value={brigade} onChange={(e) => setBrigade(e.target.value)} /></Field>
      </div>
      <ErrorMsg error={error} />
      <div className="tblw" style={{ maxHeight: 520 }}>
        <table className="t"><thead><tr><th>ID</th><th>Группа</th><th>Пол</th><th className="n">Бриг.</th><th className="n">Шед</th><th className="n">Клетка</th><th>Цв. тип</th><th className="n">Год рожд.</th><th>Статус</th></tr></thead>
          <tbody>{rows.map((a) => <tr key={a.id} className="r" onClick={() => nav(`/arm/animal/${a.id}`)}><td>{a.id}</td><td>{GROUP[a.group]}</td><td>{a.sex === 'F' ? '♀' : '♂'}</td><td className="n">{a.brigade}</td><td className="n">{a.shed}</td><td className="n">{a.cage}</td><td>{a.color}</td><td className="n">{a.birthYear}</td><td>{a.group !== 'young' && <Badge code={a.status} />}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="hint">Записей: {rows.length}. Данные читаются из dbo.FarmAnimals.</p>
    </Form>
  );
}

export function PasswordPage() {
  const s = useSession();
  const [cur, setCur] = useState(''); const [p1, setP1] = useState(''); const [p2, setP2] = useState('');
  const [err, setErr] = useState('');
  const save = async () => {
    if (!p1 || p1 !== p2) return setErr('Новый пароль и подтверждение не совпадают');
    try { await post('/auth/password', { current: cur, next: p1 }); setErr(''); setCur(''); setP1(''); setP2(''); s.toast('Пароль изменён'); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Form title="Смена пароля" commands={<button className="b def" onClick={save}>Сохранить</button>}>
      <div className="grp" style={{ maxWidth: 480 }}>
        <Field label="Текущий пароль"><input className="i" type="password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label="Новый пароль"><input className="i" type="password" value={p1} onChange={(e) => setP1(e.target.value)} /></Field>
        <Field label="Подтверждение"><input className="i" type="password" value={p2} onChange={(e) => setP2(e.target.value)} /></Field>
        <ErrorMsg error={err} />
      </div>
    </Form>
  );
}
