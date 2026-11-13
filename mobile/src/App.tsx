import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider, useSession } from './session';
import { ChooseSpeciesScreen, LoginScreen } from './screens/Login';
import { AnimalScreen, AppraisalScreen, ColorsScreen, HomeScreen, PasswordScreen, RutScreen, WhelpScreen, type Stack } from './screens/Arm';
import { Btn, C, ErrorBox, Screen } from './ui';

function NoAccess() {
  const s = useSession();
  return <Screen><ErrorBox error={`Мобильное приложение — АРМ Зверовода. Для роли «${s.user?.role}» он не подключён.`} /><Btn title="Выход" onPress={s.signOut} /></Screen>;
}

const S = createNativeStackNavigator<Stack>();

function Root() {
  const s = useSession();
  if (!s.ready) return null;
  if (!s.user) return <LoginScreen />;
  if (!s.species) return <ChooseSpeciesScreen />;
  if (!s.user.subsystems.includes('arm') && s.user.role !== 'Администратор') return <NoAccess />;
  return (
    <NavigationContainer>
      <S.Navigator screenOptions={{ headerStyle: { backgroundColor: C.chrome }, headerTintColor: C.fg, headerBackTitle: 'Назад' }}>
        <S.Screen name="Home" component={HomeScreen} options={{ title: 'АРМ Зверовода' }} />
        <S.Screen name="Animal" component={AnimalScreen} options={{ title: 'Животное' }} />
        <S.Screen name="Rut" component={RutScreen} options={{ title: 'Гон' }} />
        <S.Screen name="Whelp" component={WhelpScreen} options={{ title: 'Щенение' }} />
        <S.Screen name="Colors" component={ColorsScreen} options={{ title: 'Цвет помёта' }} />
        <S.Screen name="Appraisal" component={AppraisalScreen} options={{ title: 'Бонитировка' }} />
        <S.Screen name="Password" component={PasswordScreen} options={{ title: 'Смена пароля' }} />
      </S.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider><Root /></SessionProvider>
    </SafeAreaProvider>
  );
}
