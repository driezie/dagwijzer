import { Tabs } from 'expo-router/tabs';

import { TabBalk } from '@/components/ui/tabbalk';
import { C } from '@/constants/theme';

// Five tabs with our own tab bar (components/ui/tabbalk.tsx): the same on iOS, Android and the web.
export default function TabsLayout() {
  return (
    <Tabs tabBar={(p) => <TabBalk {...p} />}
      screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: C.background } }}>
      <Tabs.Screen name="index" options={{ title: 'Vandaag' }} />
      <Tabs.Screen name="kalender" options={{ title: 'Agenda' }} />
      <Tabs.Screen name="fotos" options={{ title: "Foto's" }} />
      <Tabs.Screen name="berichten" options={{ title: 'Berichten' }} />
      <Tabs.Screen name="meer" options={{ title: 'Instellingen' }} />
    </Tabs>
  );
}
