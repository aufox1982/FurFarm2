/** АРМ Зверовода на телефоне: поиск/сканирование, карточка, гон, щенение, цвет помёта, бонитировка, смена пароля */
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { APP_VERSION, whelpCode, type Animal, type AnimalCard, type Appraisal, type Covering, type Whelping } from '@plem/shared';
import { get, patch, post, put } from '../api';
import { useSession } from '../session';
import { ScanModal } from '../ScanModal';
import { Badge, Btn, C, ErrorBox, Field, Group, Hint, Input, NumberField, Row, Screen } from '../ui';

export type Stack = {
  Home: undefined; Animal: { id: string }; Rut: { id: string }; Whelp: { id: string }; Colors: { id: string }; Appraisal: { id: string }; Password: undefined;
};
type P<K extends keyof Stack> = NativeStackScreenProps<Stack, K>;
const GROUP: Record<Animal['group'], string> = { female: 'Самка', male: 'Самец', young: 'Молодняк' };
const today = () => new Date().toISOString().slice(0, 10);

function useCard(id: string) {
  const [card, setCard] = useState<AnimalCard | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { get<AnimalCard>(`/animals/${id}`).then(setCard).catch((e) => setError(e.message)); }, [id]);
  useFocusEffect(load);
  return { card, error, reload: load };
}
const done = (title: string, detail?: string) => Alert.alert(title, detail);

export function HomeScreen({ navigation }: P<'Home'>) {
  const s = useSession();
  const [id, setId] = useState('');
  const [error, setError] = useState('');
  const [scan, setScan] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = async (v: string) => {
    setScan(false); setId(v); setError('');
    if (!v) return setError('Введите ID животного');
    setBusy(true);
    try { await get(`/animals/${v}`); navigation.navigate('Animal', { id: v }); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Field label="ID животного"><Input big keyboardType="number-pad" placeholder="1150004" value={id} onChangeText={(t) => setId(t.trim())} onSubmitEditing={() => open(id)} /></Field>
      <Btn title="Сканировать QR" onPress={() => setScan(true)} />
      <Btn primary title="Далее" busy={busy} onPress={() => open(id)} />
      <ErrorBox error={error} />
      <Hint>Вид зверя: {s.species}. {s.user?.fullName} · {s.user?.role} · v{APP_VERSION}</Hint>
      <View style={{ height: 12 }} />
      <Btn title="Сменить пароль" onPress={() => navigation.navigate('Password')} />
      <Btn title="Выход" onPress={s.signOut} />
      <ScanModal visible={scan} onClose={() => setScan(false)} onResult={open} />
    </Screen>
  );
}

export function AnimalScreen({ route, navigation }: P<'Animal'>) {
  const { id } = route.params;
  const { card, error } = useCard(id);
  const [shed, setShed] = useState(''); const [cage, setCage] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { navigation.setOptions({ title: card ? `${id} (${GROUP[card.animal.group]})` : id }); if (card) { setShed(card.animal.shed); setCage(card.animal.cage); } }, [card]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <Screen><ErrorBox error={error} /></Screen>;
  if (!card) return <Screen><Hint>Загрузка…</Hint></Screen>;
  const a = card.animal;
  const w = card.record?.whelping;
  const save = async () => { try { await patch(`/animals/${id}/location`, { shed, cage }); setErr(''); done('Данные сохранены'); } catch (e) { setErr((e as Error).message); } };
  return (
    <Screen>
      <Group>
        <Row label="ID" value={a.id} /><Row label="Вид" value={a.species} />
        <Row label="Пол" value={(a.sex === 'F' ? 'Самка' : 'Самец') + (a.group === 'young' ? ' (молодняк)' : '')} />
        <Row label="Бригада" value={String(a.brigade ?? '')} />
        {a.group !== 'young' && <Row label="Плем. статус" value={<Badge code={a.status} />} />}
      </Group>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="№ шеда"><Input keyboardType="number-pad" value={shed} onChangeText={setShed} /></Field></View>
        <View style={{ flex: 1 }}><Field label="№ клетки"><Input keyboardType="number-pad" value={cage} onChangeText={setCage} /></Field></View>
      </View>
      <Btn title="Сохранить данные" onPress={save} />
      <ErrorBox error={err} />
      {a.group !== 'young' && <Btn primary title="Гон" onPress={() => navigation.navigate('Rut', { id })} />}
      {a.group === 'female' && <Btn primary title="Щенение" onPress={() => navigation.navigate('Whelp', { id })} />}
      {a.group === 'female' && <Btn title="Цвет помёта" onPress={() => navigation.navigate('Colors', { id })} />}
      {a.group === 'young' && <Btn primary title="Бонитировка" onPress={() => navigation.navigate('Appraisal', { id })} />}
      {a.group !== 'young' && <Hint>{card.year}: покрытий {card.record?.coverings.length || 0}{a.group === 'female' ? `, щенение ${w?.date ? `${w.date.split('-').reverse().join('.')} (шифр «${card.whelpCode}», всего ${w.live + w.dead})` : 'нет'}` : ''}</Hint>}
    </Screen>
  );
}

export function RutScreen({ route, navigation }: P<'Rut'>) {
  const { id } = route.params;
  const { card, error } = useCard(id);
  const [list, setList] = useState<Covering[]>([]);
  const [err, setErr] = useState(''); const [scanIdx, setScanIdx] = useState<number | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (card) setList(card.record?.coverings.length ? card.record.coverings : [{ mate: '', date: today() }]); }, [card]);
  if (error) return <Screen><ErrorBox error={error} /></Screen>;
  if (!card) return <Screen><Hint>Загрузка…</Hint></Screen>;
  const female = card.animal.group === 'female';
  const upd = (i: number, c: Partial<Covering>) => setList(list.map((x, j) => (j === i ? { ...x, ...c } : x)));
  const save = async () => {
    const rows = list.filter((c) => c.mate || c.date);
    if (rows.some((c) => !c.mate || !/^\d{4}-\d{2}-\d{2}$/.test(c.date))) return setErr('Заполните номер и дату (ГГГГ-ММ-ДД) в каждой строке');
    setBusy(true);
    try { await put(`/animals/${id}/coverings`, { coverings: rows }); done(`Гон записан: ${rows.length} покрыт.`); navigation.goBack(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Hint>{female ? 'Номер самца и дата покрытия' : 'Номер самки и дата покрытия'}. Не более 10 покрытий ({list.length}/10).</Hint>
      {list.map((c, i) => (
        <Group key={i} title={`Покрытие ${i + 1}`}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Input keyboardType="number-pad" placeholder={female ? '№ самца' : '№ самки'} value={c.mate} onChangeText={(t) => upd(i, { mate: t.trim() })} /></View>
            <Btn title="QR" onPress={() => setScanIdx(i)} />
          </View>
          <Input placeholder="ГГГГ-ММ-ДД" value={c.date} onChangeText={(t) => upd(i, { date: t })} />
          <Pressable onPress={() => setList(list.filter((_, j) => j !== i))}><Text style={{ color: C.bad }}>Удалить строку</Text></Pressable>
        </Group>
      ))}
      <Btn title="+ Добавить покрытие" disabled={list.length >= 10} onPress={() => setList([...list, { mate: '', date: today() }])} />
      <ErrorBox error={err} />
      <Btn primary title="Сохранить" busy={busy} onPress={save} />
      <ScanModal visible={scanIdx !== null} onClose={() => setScanIdx(null)} onResult={(v) => { if (scanIdx !== null) upd(scanIdx, { mate: v }); setScanIdx(null); }} />
    </Screen>
  );
}

const WH: [keyof Whelping, string, string][] = [['live', 'Жив', 'Live'], ['dead', 'Мертв', 'Dead'], ['fell', 'Пало', 'Fell'], ['hookedUp', 'Подсажено', 'HookedUp'], ['droppedOff', 'Отсажено', 'DroppedOff'], ['male', '♂ Мальчиков', 'Male'], ['female', '♀ Девочек', 'Female']];
export function WhelpScreen({ route, navigation }: P<'Whelp'>) {
  const { id } = route.params;
  const { card, error } = useCard(id);
  const [w, setW] = useState<Record<string, string>>({});
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!card) return;
    const x = card.record?.whelping;
    setW({ date: x?.date || today(), ...Object.fromEntries(WH.map(([k]) => [k, x ? String(x[k] ?? '') : ''])) });
  }, [card]);
  if (error) return <Screen><ErrorBox error={error} /></Screen>;
  if (!card) return <Screen><Hint>Загрузка…</Hint></Screen>;
  const n = (k: string) => Number(w[k] || 0);
  const wh: Whelping = { date: w.date, live: n('live'), dead: n('dead'), fell: n('fell'), hookedUp: n('hookedUp'), droppedOff: n('droppedOff'), male: n('male'), female: n('female') };
  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w.date || '')) return setErr('Укажите дату щенения (ГГГГ-ММ-ДД)');
    setBusy(true);
    try { const r = await put<{ whelpCode: string }>(`/animals/${id}/whelping`, { whelping: wh }); setErr(''); done(`Щенение записано, шифр «${r.whelpCode}»`); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Field label="Дата щенения"><Input value={w.date} onChangeText={(t) => setW({ ...w, date: t })} placeholder="ГГГГ-ММ-ДД" /></Field>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {WH.map(([k, l]) => <View key={k} style={{ width: '47%' }}><NumberField label={l} value={w[k] || ''} onChange={(v) => setW({ ...w, [k]: v })} /></View>)}
      </View>
      <Group>
        <Row label="Всего (авто)" value={String(wh.live + wh.dead)} />
        <Row label="Шифр щенения (вычисляется)" value={whelpCode(wh)} />
      </Group>
      <ErrorBox error={err} />
      <Btn primary title="Сохранить данные" busy={busy} onPress={save} />
      <Btn title="Цвет" onPress={() => navigation.navigate('Colors', { id })} />
    </Screen>
  );
}

export function ColorsScreen({ route, navigation }: P<'Colors'>) {
  const { id } = route.params;
  const { card, error } = useCard(id);
  const [rows, setRows] = useState<{ m: string; f: string; c: string }[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!card) return;
    const c = card.record?.colors || []; const w = card.record?.whelping;
    setRows(c.length ? c.map((x) => ({ m: String(x.male ?? ''), f: String(x.female ?? ''), c: x.color })) : [{ m: w ? String(w.male) : '', f: w ? String(w.female) : '', c: '' }]);
  }, [card]);
  if (error) return <Screen><ErrorBox error={error} /></Screen>;
  const upd = (i: number, k: 'm' | 'f' | 'c', v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    try {
      await put(`/animals/${id}/colors`, { colors: rows.map((r) => ({ male: r.m ? Number(r.m) : null, female: r.f ? Number(r.f) : null, color: r.c.trim() })) });
      done('Цвет помёта записан'); navigation.goBack();
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Screen>
      {rows.map((r, i) => (
        <Group key={i} title={`Строка ${i + 1}`}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Field label="♂"><Input keyboardType="number-pad" value={r.m} onChangeText={(t) => upd(i, 'm', t)} /></Field></View>
            <View style={{ flex: 1 }}><Field label="♀"><Input keyboardType="number-pad" value={r.f} onChangeText={(t) => upd(i, 'f', t)} /></Field></View>
          </View>
          <Field label="Цвет (с, ч, сч…)"><Input value={r.c} onChangeText={(t) => upd(i, 'c', t)} autoCapitalize="none" /></Field>
          {i > 0 && <Pressable onPress={() => setRows(rows.filter((_, j) => j !== i))}><Text style={{ color: C.bad }}>Удалить строку</Text></Pressable>}
        </Group>
      ))}
      <Btn title="+ Добавить" disabled={rows.length >= 3} onPress={() => setRows([...rows, { m: '', f: '', c: '' }])} />
      <ErrorBox error={err} />
      <Btn primary title="Сохранить данные" onPress={save} />
      <Btn title="Назад (без сохранения)" onPress={() => navigation.goBack()} />
    </Screen>
  );
}

const APF: [keyof Appraisal, string, boolean][] = [['weight', 'Вес, кг', true], ['length', 'Длина, см', true], ['cls', 'Класс', true], ['quality', 'Качество', true],
  ['colorMain', 'Цвет', false], ['tone', 'Тон', false], ['hue', 'Оттенок', false], ['extra1', 'Доп. 1', false], ['extra2', 'Доп. 2', false], ['extra3', 'Доп. 3', false], ['extra4', 'Доп. 4', false], ['extra5', 'Доп. 5', false]];
export function AppraisalScreen({ route, navigation }: P<'Appraisal'>) {
  const { id } = route.params;
  const { card, error } = useCard(id);
  const [ap, setAp] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  useEffect(() => { if (card) setAp(Object.fromEntries(APF.map(([k]) => [k, String(card.animal.appraisal[k] ?? '')]))); }, [card]);
  if (error) return <Screen><ErrorBox error={error} /></Screen>;
  const save = async () => {
    const appraisal = Object.fromEntries(APF.map(([k, , isNum]) => [k, isNum ? (ap[k]?.trim() ? Number(ap[k].replace(',', '.')) : null) : (ap[k] || '').trim()]));
    try { await put(`/animals/${id}/appraisal`, { appraisal }); done('Бонитировка записана'); navigation.goBack(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Screen>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {APF.map(([k, l, isNum]) => <View key={k} style={{ width: '47%' }}><Field label={l}><Input keyboardType={isNum ? 'decimal-pad' : 'default'} value={ap[k] || ''} onChangeText={(t) => setAp({ ...ap, [k]: t })} /></Field></View>)}
      </View>
      <ErrorBox error={err} />
      <Btn primary title="Сохранить данные" onPress={save} />
    </Screen>
  );
}

export function PasswordScreen({ navigation }: P<'Password'>) {
  const [cur, setCur] = useState(''); const [p1, setP1] = useState(''); const [p2, setP2] = useState('');
  const [err, setErr] = useState('');
  const save = async () => {
    if (!p1 || p1 !== p2) return setErr('Новый пароль и подтверждение не совпадают');
    try { await post('/auth/password', { current: cur, next: p1 }); done('Пароль изменён'); navigation.goBack(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Screen>
      <Field label="Текущий пароль"><Input secureTextEntry value={cur} onChangeText={setCur} /></Field>
      <Field label="Новый пароль"><Input secureTextEntry value={p1} onChangeText={setP1} /></Field>
      <Field label="Подтверждение"><Input secureTextEntry value={p2} onChangeText={setP2} /></Field>
      <ErrorBox error={err} />
      <Btn primary title="Сохранить" onPress={save} />
    </Screen>
  );
}
