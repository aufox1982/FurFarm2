import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { APP_VERSION, SPECIES, type LoginResponse, type Species } from '@plem/shared';
import { get, getBaseUrl, post, setBaseUrl } from '../api';
import { useSession } from '../session';
import { Btn, C, ErrorBox, Field, Group, Hint, Input, Screen } from '../ui';

export function LoginScreen() {
  const s = useSession();
  const [logins, setLogins] = useState<{ login: string; fullName: string }[]>([]);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [server, setServer] = useState(getBaseUrl());
  const [showServer, setShowServer] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const loadLogins = () => get<{ login: string; fullName: string }[]>('/auth/logins').then((l) => { setLogins(l); setError(''); if (!login && l[0]) setLogin(l[0].login); }).catch((e) => setError(e.message));
  useEffect(() => { loadLogins(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    setBusy(true); setError('');
    try {
      const r = await post<LoginResponse>('/auth/login', { login, password });
      await s.signIn(r.token, r.user, r.species, remember);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Screen>
      <Text style={{ fontSize: 22, marginTop: 12 }}>Племенная программа <Text style={{ fontSize: 13, color: C.muted }}>v{APP_VERSION}</Text></Text>
      <Field label="Пользователь">
        <View style={{ gap: 6 }}>
          {logins.map((l) => (
            <Pressable key={l.login} onPress={() => setLogin(l.login)}
              style={{ padding: 12, borderWidth: 1, borderColor: login === l.login ? C.defLine : C.line, backgroundColor: login === l.login ? C.sel : '#fff', borderRadius: 3 }}>
              <Text style={{ fontSize: 16 }}>{l.fullName}</Text><Text style={{ color: C.muted }}>{l.login}</Text>
            </Pressable>
          ))}
          {!logins.length && <Input value={login} onChangeText={setLogin} autoCapitalize="none" placeholder="Логин" />}
        </View>
      </Field>
      <Field label="Пароль"><Input value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" /></Field>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Switch value={remember} onValueChange={setRemember} /><Text>Запомнить меня на этом устройстве</Text></View>
      <ErrorBox error={error} />
      <Btn primary title="Войти" busy={busy} disabled={!login || !password} onPress={submit} />
      <Pressable onPress={() => setShowServer(!showServer)}><Hint>Сервер: {getBaseUrl()} (изменить)</Hint></Pressable>
      {showServer && (
        <Group title="Адрес сервера">
          <Input value={server} onChangeText={setServer} autoCapitalize="none" keyboardType="url" />
          <Btn title="Сохранить и проверить" onPress={async () => { await setBaseUrl(server); setShowServer(false); loadLogins(); }} />
        </Group>
      )}
    </Screen>
  );
}

export function ChooseSpeciesScreen() {
  const s = useSession();
  const [sp, setSp] = useState<Species>('Лисица');
  const [error, setError] = useState('');
  return (
    <Screen>
      <Text style={{ fontSize: 20, marginTop: 12 }}>Выбор вида зверя</Text>
      <Hint>Администратор работает одновременно только с одним видом зверя.</Hint>
      {SPECIES.map((x) => (
        <Pressable key={x} onPress={() => setSp(x)} style={{ padding: 14, borderWidth: 1, borderColor: sp === x ? C.defLine : C.line, backgroundColor: sp === x ? C.sel : '#fff' }}>
          <Text style={{ fontSize: 17 }}>{x}</Text>
        </Pressable>
      ))}
      <ErrorBox error={error} />
      <Btn primary title="OK" onPress={() => s.chooseSpecies(sp).catch((e) => setError(e.message))} />
      <Btn title="Выход" onPress={s.signOut} />
    </Screen>
  );
}
