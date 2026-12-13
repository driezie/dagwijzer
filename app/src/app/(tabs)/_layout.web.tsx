import { Tabs } from 'expo-router/tabs';

import { Icon, type IconName } from '@/components/ui/icon';
import { C, Size } from '@/constants/theme';

// Web only (a browser, for example on a laptop or an Android phone without the app): native tabs are a
// strip at the top there, so the web gets a plain tab bar at the bottom, like the apps. Same four tabs.
const TABS: { name: string; titel: string; icon: IconName }[] = [
  { name: 'index', titel: 'Vandaag', icon: 'home' },
  { name: 'fotos', titel: "Foto's", icon: 'photo' },
  { name: 'ritme', titel: 'Dagritme', icon: 'clock' },
  { name: 'meer', titel: 'Instellingen', icon: 'gear' },
];

export default function TabsWeb() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: C.primary,
      tabBarInactiveTintColor: C.muted,
      tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.separator, minHeight: Size.button + Size.tap / 2 },
      tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      sceneStyle: { backgroundColor: C.background },
    }}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{
          title: t.titel,
          tabBarIcon: ({ focused }) => <Icon name={t.icon} size={24} kleur={focused ? 'primary' : 'muted'} />,
        }} />
      ))}
    </Tabs>
  );
}
