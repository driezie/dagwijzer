import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Fragment, type ReactNode, useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ServerWeg } from '@/components/server-weg';
import { C, Radius, useThema } from '@/constants/theme';
import { useAppUpdates } from '@/lib/app-update';
import { devKoppel } from '@/lib/koppelen';
import { laadSessie, useSessie } from '@/lib/session';
import { startStroom } from '@/lib/stroom';
import { useVolgTelefoon } from '@/lib/weergave';

SplashScreen.preventAutoHideAsync().catch(() => {});
// Development: pair by itself with EXPO_PUBLIC_DEV_KOPPELCODE (lib/koppelen.ts)
void laadSessie().then(() => devKoppel()).catch(() => {});

/**
 * Every screen is drawn inside this: when the look changes (light or dark), the key changes and the screen
 * draws again in the new colours, while the navigation (which page, what is behind it) stays as it is.
 */
export function ThemaLaag({ children }: { children: ReactNode }) {
  return <Fragment key={useThema()}>{children}</Fragment>;
}
const themaLaag = ({ children }: { children: ReactNode }) => <ThemaLaag>{children}</ThemaLaag>;

export default function RootLayout() {
  const { geladen, sessie } = useSessie();
  const thema = useThema();
  useVolgTelefoon();
  useAppUpdates();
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
  useEffect(() => { if (geladen) void SplashScreen.hideAsync().catch(() => {}); }, [geladen]);
  // Live stream from the hub while paired; a new key (pairing again) opens a new one.
  const sleutel = sessie?.sleutel;
  useEffect(() => (sleutel ? startStroom() : undefined), [sleutel]);
  if (!geladen) return null;
  const gekoppeld = !!sessie;
  const instellen = sessie?.ingesteld === false;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.background }}>
      <StatusBar style={thema === 'donker' ? 'light' : 'dark'} />
      <Stack screenLayout={themaLaag} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.background } }}>
        <Stack.Protected guard={!gekoppeld}>
          <Stack.Screen name="koppelen" />
        </Stack.Protected>
        <Stack.Protected guard={instellen}>
          <Stack.Screen name="setup" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={gekoppeld && !instellen}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="moment" options={blad} />
          <Stack.Screen name="profiel" options={detail} />
          <Stack.Screen name="foto" options={blad} />
          <Stack.Screen name="live" options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: C.black } }} />
          <Stack.Screen name="thema" options={detail} />
          <Stack.Screen name="afspraak" options={blad} />
          <Stack.Screen name="google" options={detail} />
          <Stack.Screen name="weergave" options={detail} />
          <Stack.Screen name="ritme" options={detail} />
          <Stack.Screen name="logboek" options={detail} />
          <Stack.Screen name="gebeurtenis" options={detail} />
          <Stack.Screen name="onderhoud" options={detail} />
          <Stack.Screen name="telefoons" options={detail} />
          <Stack.Screen name="meldingen" options={detail} />
          <Stack.Screen name="verjaardagen" options={detail} />
          <Stack.Screen name="verjaardag" options={blad} />
          {/* Crop and move a photo before it is sent (lib/uitsnede.ts); over any page or sheet, no swipe away. */}
          <Stack.Screen name="uitsnede" options={{ presentation: 'fullScreenModal', gestureEnabled: false, contentStyle: { backgroundColor: C.background } }} />
        </Stack.Protected>
      </Stack>
      {gekoppeld ? <ServerWeg /> : null}
    </GestureHandlerRootView>
  );
}
