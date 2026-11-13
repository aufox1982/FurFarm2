/** Элементы интерфейса в стиле мобильного клиента 1С */
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const C = {
  page: '#ffffff', chrome: '#f2f2f2', line: '#d4d4d4', line2: '#bdbdbd', fg: '#333333', muted: '#7a7a7a',
  def: '#fcdc3d', defLine: '#d9b51f', sel: '#fbed9e', bad: '#c43c2f', badBg: '#fdecea', ok: '#2e7d32', info: '#fff8d6',
};
const ST: Record<string, string> = { СЭ: '#7b4fb0', Э: '#3a6cc4', ПП: '#3c8c4a', П: '#b08a1e', М: '#8e8e8e' };

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: C.page }}>
      {scroll ? <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">{children}</ScrollView> : <View style={s.body}>{children}</View>}
    </SafeAreaView>
  );
}

export function Btn({ title, onPress, primary, disabled, busy }: { title: string; onPress: () => void; primary?: boolean; disabled?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [s.btn, primary && s.btnDef, (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
      {busy ? <ActivityIndicator color={C.fg} /> : <Text style={[s.btnText, primary && { fontWeight: '700' }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return <View style={{ gap: 3 }}><Text style={s.label}>{label}{sub ? <Text style={{ color: C.muted }}>  {sub}</Text> : null}</Text>{children}</View>;
}
export function Input(props: TextInputProps & { big?: boolean }) {
  const { big, style, ...rest } = props;
  return <TextInput placeholderTextColor="#aaa" {...rest} style={[s.input, big && s.inputBig, props.editable === false && s.readonly, style]} />;
}
export const ErrorBox = ({ error }: { error?: string }) => (error ? <View style={s.err}><Text style={{ color: C.bad }}>{error}</Text></View> : null);
export const Hint = ({ children }: { children: ReactNode }) => <Text style={s.hint}>{children}</Text>;
export const Group = ({ title, children }: { title?: string; children: ReactNode }) => (
  <View style={s.group}>{title ? <Text style={s.groupTitle}>{title}</Text> : null}{children}</View>
);
export function Badge({ code }: { code?: string | null }) {
  if (!code) return <Text style={{ color: C.muted }}>—</Text>;
  return <Text style={[s.badge, { backgroundColor: ST[code] || '#999' }]}>{code}</Text>;
}
export function Row({ label, value }: { label: string; value: ReactNode }) {
  return <View style={s.row}><Text style={{ color: C.muted }}>{label}</Text>{typeof value === 'string' || typeof value === 'number' ? <Text style={{ fontWeight: '600' }}>{value}</Text> : value}</View>;
}

/** Числовое поле с крупной цифровой клавиатурой (по ТЗ: щенение) */
export function NumberField({ label, sub, value, onChange }: { label: string; sub?: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(value);
  const press = (k: string) => setV(k === 'C' ? '' : k === '⌫' ? v.slice(0, -1) : (v + k).replace(/^0+(?=\d)/, '').slice(0, 2));
  return (
    <Field label={label} sub={sub}>
      <Pressable onPress={() => { setV(value); setOpen(true); }} style={[s.input, { justifyContent: 'center' }]}><Text style={{ fontSize: 17 }}>{value || ' '}</Text></Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.shade} onPress={() => setOpen(false)} />
        <View style={s.sheet}>
          <Text style={{ fontSize: 16, fontWeight: '600' }}>{label}</Text>
          <Text style={s.npVal}>{v || '0'}</Text>
          <View style={s.np}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((k) => (
              <Pressable key={k} onPress={() => press(k)} style={({ pressed }) => [s.npKey, pressed && { backgroundColor: C.sel }]}><Text style={{ fontSize: 22 }}>{k}</Text></Pressable>
            ))}
          </View>
          <Btn primary title="Готово" onPress={() => { onChange(v); setOpen(false); }} />
        </View>
      </Modal>
    </Field>
  );
}

export const s = StyleSheet.create({
  body: { padding: 14, gap: 12 },
  btn: { minHeight: 46, borderWidth: 1, borderColor: C.line2, backgroundColor: '#f4f4f4', borderRadius: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  btnDef: { backgroundColor: C.def, borderColor: C.defLine },
  btnText: { fontSize: 16, color: C.fg },
  label: { fontSize: 13, color: '#555' },
  input: { minHeight: 44, borderWidth: 1, borderColor: C.line2, borderRadius: 3, paddingHorizontal: 10, fontSize: 17, color: C.fg, backgroundColor: '#fff' },
  inputBig: { minHeight: 52, fontSize: 24, letterSpacing: 1 },
  readonly: { backgroundColor: C.chrome, color: '#666' },
  err: { backgroundColor: C.badBg, borderWidth: 1, borderColor: '#f1c3bd', padding: 10, borderRadius: 3 },
  hint: { color: C.muted, fontSize: 13 },
  group: { borderWidth: 1, borderColor: C.line, padding: 12, gap: 10, borderRadius: 3 },
  groupTitle: { fontWeight: '700', color: '#555' },
  badge: { color: '#fff', fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 3, overflow: 'hidden', alignSelf: 'flex-start' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: '#fff', padding: 16, gap: 12, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  npVal: { fontSize: 30, textAlign: 'right', borderWidth: 1, borderColor: C.line2, padding: 8, borderRadius: 4 },
  np: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  npKey: { width: '31.5%', height: 58, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line2, borderRadius: 6, backgroundColor: '#f6f6f6' },
});
