import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { C, donker, Radius } from '@/constants/theme';
import { laadSessie, useSessie } from '@/lib/session';
import { startStroom } from '@/lib/stroom';
import { useVolgTelefoon } from '@/lib/weergave';

SplashScreen.preventAutoHideAsync().catch(() => {});
void laadSessie();

// Pages further in draw their own bar (components/ui/pagina.tsx); the stack only slides them in and back.
const detail = { headerShown: false, contentStyle: { backgroundColor: C.background } };
const blad = {
  presentation: 'formSheet' as const,
  sheetAllowedDetents: [0.9],
  sheetGrabberVisible: true,
  sheetCornerRadius: Radius.xl,
  headerShown: false,
  contentStyle: { backgroundColor: C.background },
};

export default function RootLayout() {
  const { geladen, sessie } = useSessie();
  useVolgTelefoon();
  useEffect(() => { if (geladen) void SplashScreen.hideAsync().catch(() => {}); }, [geladen]);
  // Live stream from the hub while paired; a new key (pairing again) opens a new one.
  const sleutel = sessie?.sleutel;
  useEffect(() => (sleutel ? startStroom() : undefined), [sleutel]);
  if (!geladen) return null;
  const gekoppeld = !!sessie;
  const instellen = sessie?.ingesteld === false;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.background }}>
      <StatusBar style={donker ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.background } }}>
        <Stack.Protected guard={!gekoppeld}>
          <Stack.Screen name="koppelen" />
        </Stack.Protected>
        <Stack.Protected guard={instellen}>
          <Stack.Screen name="setup" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={gekoppeld && !instellen}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="moment" options={blad} />
          <Stack.Screen name="profiel" options={blad} />
          <Stack.Screen name="foto" options={blad} />
          <Stack.Screen name="live" options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: C.black } }} />
          <Stack.Screen name="thema" options={detail} />
          <Stack.Screen name="agenda" options={detail} />
          <Stack.Screen name="google" options={detail} />
          <Stack.Screen name="weergave" options={detail} />
          <Stack.Screen name="ritme" options={detail} />
          <Stack.Screen name="logboek" options={detail} />
          <Stack.Screen name="gebeurtenis" options={detail} />
          <Stack.Screen name="onderhoud" options={detail} />
          <Stack.Screen name="telefoons" options={detail} />
          <Stack.Screen name="meldingen" options={detail} />
        </Stack.Protected>
      </Stack>
    </GestureHandlerRootView>
  );
}
