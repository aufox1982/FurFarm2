/** Отбор зверей: форма по листу «Отбор стадо самки» для самок, самцов и молодняка + списки и справочники */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CULL_CODES, MODES, calcGroupsFor, indicatorsReady, STATUSES, STATUS_NAMES, allParams, applyFilters, fillFilters, poolFor, ranges,
  type Animal, type CalcResponse, type ModeId, type RunSelectionResponse, type SavedSelection, type SelectionPool, type Thresholds,
} from '@plem/shared';
import { del, get, post } from '../api';
import { useSession } from '../session';
import { Badge, ErrorMsg, Field, Form, Kpi, outcomeColor } from '../components/ui';

type Raw = Record<string, string>; // ключ: param|outcome|op
const toRaw = (t: Thresholds): Raw => {
  const r: Raw = {};
  for (const [p, outs] of Object.entries(t)) for (const [o, c] of Object.entries(outs)) {
    if (c.values) r[`${p}|${o}|values`] = c.values.join(', ');
    if (c.from !== undefined && c.from !== null) r[`${p}|${o}|from`] = String(c.from);
    if (c.to !== undefined && c.to !== null) r[`${p}|${o}|to`] = String(c.to);
  }
  return r;
};
const fromRaw = (r: Raw): Thresholds => {
  const t: Thresholds = {};
  for (const [k, v] of Object.entries(r)) {
    if (!v.trim()) continue;
    const [p, o, op] = k.split('|');
    t[p] = t[p] || {}; t[p][o] = t[p][o] || {};
    if (op === 'values') t[p][o].values = v.split(',').map((x) => x.trim()).filter(Boolean);
    else (t[p][o] as Record<string, number>)[op] = Number(v.replace(',', '.'));
  }
  return t;
};

export function SelectionPage() {
  const { mode: modeParam = 'F' } = useParams();
  const mode = (['F', 'M', 'YP', 'YF'].includes(modeParam) ? modeParam : 'F') as ModeId;
  const M = MODES[mode];
  const nav = useNavigate(); const s = useSession();
  const [sex, setSex] = useState<'F' | 'M'>('F');
  const [pool, setPool] = useState<SelectionPool | null>(null);
  const [name, setName] = useState('');
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [raw, setRaw] = useState<Raw>(toRaw(M.defaults));
  const [cull, setCull] = useState<string[]>(M.allowCull ? ['2П', '1Н'] : []);
  const [keep, setKeep] = useState(2);
  const [onlyPre, setOnlyPre] = useState(true);
  const [rng, setRng] = useState<ReturnType<typeof ranges> | null>(null);
  const [result, setResult] = useState<RunSelectionResponse | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => get<SelectionPool>(`/selection/pool?mode=${mode}&sex=${sex}`).then(setPool).catch((e) => setError(e.message));
  useEffect(() => {
    setRaw(toRaw(M.defaults)); setFilters({}); setRng(null); setResult(null); setError('');
    setCull(M.allowCull ? ['2П', '1Н'] : []);
    setName(`${M.title}${M.sexed ? (sex === 'F' ? ' — самочки' : ' — самцы') : ''} · ${s.species}`);
    load();
  }, [mode, sex, s.species]); // eslint-disable-line react-hooks/exhaustive-deps

  const lookup = useMemo(() => {
    const m = new Map<string, Animal>([...(pool?.parents || []), ...(pool?.animals || [])].map((a) => [a.id, a]));
    return (id: string | null) => (id ? m.get(id) : undefined);
  }, [pool]);
  const group = pool ? poolFor(mode, pool.animals, sex, mode === 'YF' && onlyPre) : [];
  const filtered = applyFilters(mode, group, filters);
  const calcDone = !M.needsCalc || indicatorsReady(mode, [...(pool?.animals || []), ...(pool?.parents || [])]);

  const calc = async () => {
    try { const r = await post<CalcResponse>('/indicators/calc', { groups: calcGroupsFor(mode) }); s.toast('Показатели рассчитаны', r.log.join('; ')); load(); } catch (e) { setError((e as Error).message); }
  };
  const fill = () => {
    if (!name.trim()) return setError('Заполните поле «Название отбора»');
    setError('');
    const f = fillFilters(mode, group, new Set(pool?.usedIds || []));
    if (!Object.values(f).some((v) => v.length)) s.toast('Все звери обработаны', 'Фильтр пуст — отбор по группе завершён');
    setFilters(f);
  };
  const minmax = () => { if (!filtered.length) return setError('Фильтр пуст — нажмите «Зап. фильтр»'); setError(''); setRng(ranges(mode, filtered, lookup)); };
  const run = async () => {
    setBusy(true); setError('');
    try {
      const r = await post<RunSelectionResponse>('/selection/run', { mode, sex: M.sexed ? sex : undefined, name, filters, thresholds: fromRaw(raw), cull, keepClasses: keep, onlyPreselected: onlyPre });
      setResult(r); s.toast(`Отбор проведён: ${r.total} зверей, на племя ${r.kept}`, M.writes); load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const removeHist = async (h: SavedSelection) => { await del(`/selection/history/${h.id}`); load(); };

  const outCodes = M.outcomes.map((o) => o.code).concat(M.noneLabel);
  const numParams = allParams(mode).filter((p) => p.type === 'num').slice(0, 8);
  const resultOf = (a: Animal) => mode === 'YP' ? a.preUsage : mode === 'YF' ? (a.appraisal.cls ? `Класс ${a.appraisal.cls}` : '') : a.status;

  return (
    <Form title="Отбор зверей" commands={<>
      {M.needsCalc && <button className="b" onClick={calc}>Расчёт показателей воспроизводства</button>}
      <button className="b" onClick={fill}>Зап. фильтр</button>
      <button className="b" onClick={minmax}>max/min/бонтир</button>
      <button className="b def" disabled={busy} onClick={run}>{mode === 'YP' ? 'Провести предварительный подбор' : mode === 'YF' ? 'Провести окончательный подбор' : 'Провести отбор'}</button>
      <button className="b" onClick={() => { setRaw({}); setRng(null); }}>Очистить параметры</button>
      <Link className="b" to="/sel/dictionaries">Справочник</Link>
    </>}>
      <div className="tabs">{(Object.keys(MODES) as ModeId[]).map((k) => <button key={k} aria-selected={k === mode} onClick={() => nav(`/sel/run/${k}`)}>{MODES[k].tab}</button>)}</div>
      {M.sexed && <div className="tabs" style={{ border: 0 }}>{(['F', 'M'] as const).map((x) => <button key={x} aria-selected={sex === x} onClick={() => setSex(x)}>{x === 'F' ? 'Самочки' : 'Самцы'}</button>)}</div>}
      {!calcDone && <div className="msg info">Показатели воспроизводства не рассчитаны — нажмите «Расчёт показателей воспроизводства».</div>}
      <ErrorMsg error={error} />
      <div className="cols2">
        <div className="grp">
          <Field label="Вид зверя"><input className="i" readOnly value={s.species || ''} /></Field>
          <Field label="0. Название отбора" sql="NameFilter"><input className="i" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        </div>
        <div className="grp">
          <Field label="Зверей в группе"><input className="i" readOnly value={group.length} /></Field>
          <Field label="Отобрано фильтром"><input className="i" readOnly value={filtered.length} /></Field>
          {mode === 'YF' && <>
            <label className="ck"><input type="checkbox" checked={onlyPre} onChange={(e) => setOnlyPre(e.target.checked)} /> Только прошедшие предварительный отбор</label>
            <Field label="На племя классы с 1 по"><select className="i" value={keep} onChange={(e) => setKeep(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
          </>}
        </div>
      </div>

      <div className="grp box"><div className="gt">Фильтр</div>
        {M.filters.map((f) => (
          <Field key={f.key} label={f.label} sql={f.sql}>
            <div className="chips">{(filters[f.key] || []).length ? filters[f.key].map((v) => (
              <span className="chip" key={v}>{v}<button title="Удалить значение" onClick={() => setFilters({ ...filters, [f.key]: filters[f.key].filter((x) => x !== v) })}>✕</button></span>
            )) : <span className="hint">не заполнено — нажмите «Зап. фильтр»</span>}</div>
          </Field>
        ))}
        {M.allowCull && <Field label="5.8 Выбраковать (→ М)" sql="NotesCode"><div className="chips">{CULL_CODES.map((c) => (
          <button key={c} className={'chip tog' + (cull.includes(c) ? ' on' : '')} onClick={() => setCull(cull.includes(c) ? cull.filter((x) => x !== c) : [...cull, c])}>{c}</button>
        ))}</div></Field>}
        <p className="hint">«Зап. фильтр» подставляет значения по зверям, ещё не вошедшим в сохранённые отборы; лишние значения удалите ✕.</p>
      </div>

      <div className="grp box"><div className="gt">Параметры отбора по {mode === 'YF' ? 'классам бонитировки' : mode === 'YP' ? 'родителям' : 'племенным статусам'}</div>
        <p className="hint">«&gt;» — не меньше, «&lt;» — не больше; для справочных признаков — допустимые значения через запятую (пусто — любые). Зверь получает первый исход, все условия которого выполнены.{M.outcomes.some((o) => o.required) && ' * — колонку обязательно заполнить.'}</p>
        <div className="tblw" style={{ maxHeight: 560 }}>
          <table className="t">
            <thead>
              <tr><th rowSpan={2}>Параметры отбора</th><th rowSpan={2} className="n">min</th><th rowSpan={2} className="n">max</th>
                {M.outcomes.map((o) => <th key={o.code} colSpan={o.ops.length} className="c"><Badge code={o.code} />{o.required && ' *'}</th>)}</tr>
              <tr>{M.outcomes.flatMap((o) => o.ops.map((op) => <th key={o.code + op} className="n">{op === 'from' ? '>' : '<'}</th>))}</tr>
            </thead>
            <tbody>
              {M.groups.map((g) => [
                <tr key={g.title} className="sec"><td colSpan={3 + M.outcomes.reduce((n, o) => n + o.ops.length, 0)}>{g.title}</td></tr>,
                ...g.params.map((p) => {
                  const r = rng?.[p.key];
                  return (
                    <tr key={p.key}>
                      <td>{p.label}<span className="sqlf">{p.sql}</span></td>
                      {p.type === 'dict'
                        ? <td colSpan={2} className="mut" style={{ whiteSpace: 'normal', maxWidth: 260 }}>{Array.isArray(r) && typeof r[0] === 'string' ? (r as string[]).join(', ') : ''}</td>
                        : <><td className="n mut">{r ? (r as number[])[0] : ''}</td><td className="n mut">{r ? (r as number[])[1] : ''}</td></>}
                      {M.outcomes.map((o) => p.type === 'dict'
                        ? <td key={o.code} colSpan={o.ops.length}><input className="i dct" placeholder="любые" value={raw[`${p.key}|${o.code}|values`] || ''} onChange={(e) => setRaw({ ...raw, [`${p.key}|${o.code}|values`]: e.target.value })} /></td>
                        : o.ops.map((op) => <td key={o.code + op} className="n"><input className="i" inputMode="decimal" value={raw[`${p.key}|${o.code}|${op}`] || ''} onChange={(e) => setRaw({ ...raw, [`${p.key}|${o.code}|${op}`]: e.target.value })} /></td>))}
                    </tr>
                  );
                }),
              ])}
            </tbody>
          </table>
        </div>
      </div>

      {result && (
        <div className="grp box"><div className="gt">Итоги «{result.saved.name}»</div>
          <div className="kpis"><Kpi value={result.total} label="участвовало в отборе" /><Kpi value={result.kept} label="оставлено на племя" />
            <Kpi value={`${Math.round(result.kept / (result.total || 1) * 100)}%`} label="доля оставленных" /><Kpi value={result.counts[M.noneLabel] || 0} label={M.noneLabel.toLowerCase()} /></div>
          <div className="dist">{outCodes.map((c) => (
            <div className="bar" key={c}>{c === M.noneLabel ? <span className="hint">{c}</span> : <Badge code={c} />}
              <div className="tr"><div className="fl" style={{ width: `${(result.counts[c] || 0) / (result.total || 1) * 100}%`, background: outcomeColor(c) }} /></div>
              <span className="n">{result.counts[c] || 0}</span></div>
          ))}</div>
          <p className="hint">Результат записан: {M.writes}.</p>
        </div>
      )}

      <div className="grp box"><div className="gt">Сохранённые отборы</div>
        {pool?.history.length ? (
          <div className="tblw"><table className="t">
            <thead><tr><th>Удалить</th><th>Название отбора</th><th>Расшифровка</th>{outCodes.map((c) => <th key={c} className="n">{c}</th>)}<th className="n">Всего</th></tr></thead>
            <tbody>{pool.history.map((h) => (
              <tr key={h.id}><td><button className="lnk" onClick={() => removeHist(h)}>Удалить</button></td><td>{h.name}</td><td className="mut" style={{ whiteSpace: 'normal', minWidth: 260 }}>{h.description}</td>
                {outCodes.map((c) => <td key={c} className="n">{h.counts[c] || 0}</td>)}<td className="n"><b>{h.total}</b></td></tr>
            ))}</tbody>
          </table></div>
        ) : <p className="hint">Отборы ещё не проводились.</p>}
      </div>

      <div className="grp box"><div className="gt">Звери группы и результат</div>
        <div className="tblw" style={{ maxHeight: 400 }}><table className="t">
          <thead><tr>{M.sexed ? <><th>№ щенка</th><th>№ м</th><th>ст. м</th><th>№ о</th><th>ст. о</th></> : <><th>№ зверя</th><th>цв. тип</th><th>происх.</th><th className="n">год рожд.</th></>}
            {numParams.map((p) => <th key={p.key} className="n">{p.label.replace(/^[\d.]+ /, '')}<span className="sqlf">{p.sql}</span></th>)}
            {mode === 'F' && <th>Прим.</th>}<th>Результат</th></tr></thead>
          <tbody>{group.map((a) => (
            <tr key={a.id} className="r" onClick={() => nav(`/arm/animal/${a.id}`)}>
              {M.sexed ? <><td>{a.id}</td><td>{a.mumId}</td><td><Badge code={lookup(a.mumId)?.status} /></td><td>{a.dadId}</td><td><Badge code={lookup(a.dadId)?.status} /></td></>
                : <><td>{a.id}</td><td>{a.color}</td><td>{a.origin}</td><td className="n">{a.birthYear}</td></>}
              {numParams.map((p) => { const v = p.get(a, lookup); return <td key={p.key} className="n">{v ?? <span className="mut">—</span>}</td>; })}
              {mode === 'F' && <td>{a.notesCode}</td>}
              <td>{resultOf(a) ? <Badge code={resultOf(a) === 'Оставить' ? 'На племя' : resultOf(a) === 'Нет' ? null : resultOf(a)} /> : <span className="mut">—</span>}{mode === 'YF' && a.usage && <span className="hint"> {a.usage}</span>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>
    </Form>
  );
}

export function HerdList() {
  const { sex = 'F' } = useParams();
  const s = useSession(); const nav = useNavigate();
  const [rows, setRows] = useState<Animal[]>([]); const [error, setError] = useState('');
  const load = () => get<Animal[]>(`/animals?group=${sex === 'F' ? 'female' : 'male'}`).then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [sex, s.species]); // eslint-disable-line react-hooks/exhaustive-deps
  const calc = async () => { try { const r = await post<CalcResponse>('/indicators/calc', { groups: [sex] }); s.toast('Показатели рассчитаны', r.log.join('; ')); load(); } catch (e) { setError((e as Error).message); } };
  const P = allParams(sex === 'F' ? 'F' : 'M').filter((p) => p.repro);
  const sorted = [...rows].sort((a, b) => STATUSES.indexOf(a.status as never) - STATUSES.indexOf(b.status as never));
  return (
    <Form title={sex === 'F' ? 'Самки' : 'Самцы'} commands={<><button className="b def" onClick={calc}>Расчёт показателей воспроизводства</button><Link className="b" to={`/sel/run/${sex}`}>{sex === 'F' ? 'Отбор самок' : 'Отбор самцов'}</Link></>}>
      <ErrorMsg error={error} />
      <div className="tblw" style={{ maxHeight: 600 }}><table className="t">
        <thead><tr><th>№ зверя</th><th>цв. тип</th><th>происх.</th><th className="n">год рожд.</th><th className="n">разм.</th><th className="n">вес</th><th className="n">кл.</th>
          {P.map((p) => <th key={p.key} className="n">{p.label.replace(/^[\d.]+ /, '')}<span className="sqlf">{p.sql}</span></th>)}{sex === 'F' && <th>Прим.</th>}<th>Плем. статус</th><th>Плем. использование</th></tr></thead>
        <tbody>{sorted.map((a) => (
          <tr key={a.id} className="r" onClick={() => nav(`/arm/animal/${a.id}`)}><td>{a.id}</td><td>{a.color}</td><td>{a.origin}</td><td className="n">{a.birthYear}</td><td className="n">{a.appraisal.length}</td><td className="n">{a.appraisal.weight}</td><td className="n">{a.appraisal.cls}</td>
            {P.map((p) => <td key={p.key} className="n">{p.get(a, () => undefined) ?? <span className="mut">—</span>}</td>)}{sex === 'F' && <td>{a.notesCode}</td>}<td><Badge code={a.status} /></td><td>{a.usage}</td></tr>
        ))}</tbody>
      </table></div>
    </Form>
  );
}

export function YoungList() {
  const [rows, setRows] = useState<Animal[]>([]); const nav = useNavigate(); const s = useSession();
  useEffect(() => { get<Animal[]>('/animals?group=young').then(setRows).catch(() => setRows([])); }, [s.species]);
  return (
    <Form title="Молодняк" commands={<><Link className="b" to="/sel/run/YP">Предварительный отбор</Link><Link className="b" to="/sel/run/YF">Окончательный отбор</Link></>}>
      <div className="tblw" style={{ maxHeight: 600 }}><table className="t">
        <thead><tr><th>№ щенка</th><th>Пол</th><th>цв. тип</th><th>№ м</th><th>№ о</th><th className="n">вес</th><th className="n">длина</th><th className="n">кач.</th><th>Предв. плем. исп.</th><th className="n">Класс</th><th>Плем. исп.</th></tr></thead>
        <tbody>{rows.map((a) => <tr key={a.id} className="r" onClick={() => nav(`/arm/animal/${a.id}`)}><td>{a.id}</td><td>{a.sex === 'F' ? '♀' : '♂'}</td><td>{a.color}</td><td>{a.mumId}</td><td>{a.dadId}</td><td className="n">{a.appraisal.weight}</td><td className="n">{a.appraisal.length}</td><td className="n">{a.appraisal.quality}</td><td>{a.preUsage}</td><td className="n">{a.appraisal.cls}</td><td>{a.usage}</td></tr>)}</tbody>
      </table></div>
    </Form>
  );
}

export function CalcPage() {
  const [groups, setGroups] = useState<('F' | 'M')[]>(['F', 'M']);
  const [log, setLog] = useState<string[]>([]); const [error, setError] = useState('');
  const s = useSession();
  const run = async () => { try { setLog((await post<CalcResponse>('/indicators/calc', { groups })).log); setError(''); } catch (e) { setError((e as Error).message); } };
  return (
    <Form title="Расчёт показателей воспроизводства" commands={<button className="b def" disabled={!groups.length} onClick={run}>Рассчитать</button>}>
      <div className="grp" style={{ maxWidth: 520 }}>
        <Field label="Вид зверя"><input className="i" readOnly value={s.species || ''} /></Field>
        <Field label="Группы"><div className="inl">{(['F', 'M'] as const).map((g) => (
          <label key={g} className="ck"><input type="checkbox" checked={groups.includes(g)} onChange={(e) => setGroups(e.target.checked ? [...groups, g] : groups.filter((x) => x !== g))} /> {g === 'F' ? 'Самки' : 'Самцы'}</label>
        ))}</div></Field>
        <p className="hint">За все годы = итоги на год загрузки + показатели с года начала учёта (Администрирование → параметры расчёта).</p>
      </div>
      <ErrorMsg error={error} />
      <div className="logwin">{log.length ? log.join('\n') : 'Нажмите «Рассчитать».'}</div>
    </Form>
  );
}

export function HistoryPage() {
  const [rows, setRows] = useState<SavedSelection[]>([]); const s = useSession();
  useEffect(() => { get<SavedSelection[]>('/selection/history').then(setRows).catch(() => setRows([])); }, [s.species]);
  const group = (k: string) => { const m = MODES[k.replace(/[FM]$/, '') as ModeId] || MODES[k as ModeId]; return m ? m.tab + (m.sexed ? (k.endsWith('F') ? ' · самочки' : ' · самцы') : '') : k; };
  return (
    <Form title="Справочник отборов">
      <p className="hint">Сохранённые отборы по виду «{s.species}».</p>
      <div className="tblw"><table className="t">
        <thead><tr><th>Группа</th><th>Название</th><th>Расшифровка</th><th>Итоги</th><th className="n">Всего</th><th className="n">На племя</th><th>Автор</th><th>Дата</th></tr></thead>
        <tbody>{rows.map((h) => <tr key={h.id}><td>{group(h.modeKey)}</td><td>{h.name}</td><td className="mut" style={{ whiteSpace: 'normal', minWidth: 240 }}>{h.description}</td>
          <td>{Object.entries(h.counts).filter(([, v]) => v).map(([c, v]) => `${c}: ${v}`).join(', ')}</td><td className="n">{h.total}</td><td className="n">{h.kept}</td><td>{h.createdBy}</td><td>{new Date(h.createdAt).toLocaleString('ru')}</td></tr>)}</tbody>
      </table></div>
    </Form>
  );
}

export function DictionariesPage() {
  const [data, setData] = useState<Record<string, { value: string; count: number }[]>>({});
  const [tab, setTab] = useState('color'); const s = useSession();
  useEffect(() => { get<typeof data>('/dictionaries').then(setData).catch(() => setData({})); }, [s.species]);
  const tabs: [string, string][] = [['color', 'Цветовые типы'], ['origin', 'Происхождение'], ['colorMain', 'Окрасы'], ['tone', 'Тона']];
  return (
    <Form title="Значения фильтров отбора">
      <div className="tabs">{tabs.map(([k, t]) => <button key={k} aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}</div>
      <div className="tblw"><table className="t"><thead><tr><th>Значение</th><th className="n">Зверей</th></tr></thead>
        <tbody>{(data[tab] || []).map((x) => <tr key={x.value}><td>{x.value}</td><td className="n">{x.count}</td></tr>)}</tbody></table></div>
    </Form>
  );
}

export function StatusesPage() {
  return (
    <Form title="Племенные статусы">
      <div className="tblw"><table className="t"><thead><tr><th>Код</th><th>Наименование</th><th>Обязателен в отборе</th></tr></thead>
        <tbody>{STATUSES.map((x) => <tr key={x}><td><Badge code={x} /></td><td>{STATUS_NAMES[x]}</td><td>{['ПП', 'П', 'М'].includes(x) ? 'да' : 'нет'}</td></tr>)}</tbody></table></div>
      <div className="grp box"><div className="gt">Коды примечаний (NotesCode)</div><p className="hint">1П, 2П, 3П — пустая N последних лет · 1Н, 2Н, 3Н — все щенки мёртвые N лет · 10, 20, 30 — 0 щенков на отсадку при живых, N лет.</p></div>
    </Form>
  );
}

export function BreedingPage() {
  return <Form title="Селекция"><div className="pholder"><b>Раздел в разработке</b><p className="hint">Состав подсистемы определяется на следующем этапе.</p></div></Form>;
}
