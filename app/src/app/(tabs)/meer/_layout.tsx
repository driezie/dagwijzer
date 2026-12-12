import { Stack } from 'expo-router';

import { C } from '@/constants/theme';

// The Instellingen tab is its own native stack, so iOS draws the large title that collapses into the
// bar while you scroll the native list.
export default function InstellingenStack() {
  return (
    <Stack screenOptions={{
      headerLargeTitle: true,
      headerTransparent: true,
      headerBlurEffect: 'systemChromeMaterial',
      headerLargeTitleShadowVisible: false,
      headerTintColor: C.primary,
      contentStyle: { backgroundColor: C.background },
    }}>
      <Stack.Screen name="index" options={{ title: 'Instellingen' }} />
    </Stack>
  );
}
