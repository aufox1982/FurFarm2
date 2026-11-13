/** Сканирование QR трафаретки камерой телефона (expo-camera) */
import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Btn, C } from './ui';

/** QR формируется в Excel: «ID: 1150045\nВид: Соболь\nБригада: 1» или просто номер */
export function parseQr(raw: string) {
  const m = raw.match(/ID\s*[:=]\s*(\d+)/i);
  return (m ? m[1] : raw).trim();
}

export function ScanModal({ visible, onResult, onClose }: { visible: boolean; onResult: (id: string) => void; onClose: () => void }) {
  const [perm, request] = useCameraPermissions();
  const [done, setDone] = useState(false);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} onShow={() => setDone(false)}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
        {!perm?.granted ? (
          <View style={{ flex: 1, padding: 20, gap: 12, justifyContent: 'center', backgroundColor: '#fff' }}>
            <Text style={{ fontSize: 16 }}>Для сканирования QR-кодов нужен доступ к камере.</Text>
            <Btn primary title="Разрешить доступ к камере" onPress={request} />
            <Btn title="Отмена" onPress={onClose} />
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={done ? undefined : ({ data }) => { setDone(true); onResult(parseQr(data)); }} />
            <View style={st.frame} pointerEvents="none" />
            <View style={st.bottom}>
              <Text style={{ color: '#fff', textAlign: 'center' }}>Наведите камеру на QR-код трафаретки</Text>
              <Btn title="Отмена" onPress={onClose} />
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
const st = StyleSheet.create({
  frame: { position: 'absolute', top: '25%', left: '15%', right: '15%', aspectRatio: 1, borderWidth: 3, borderColor: C.def, borderRadius: 8 },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 24, gap: 12 },
});
