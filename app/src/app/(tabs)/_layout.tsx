import { NativeTabs } from 'expo-router/native-tabs';

import { C } from '@/constants/theme';

// Four tabs, one-word labels; native tab bar (Liquid Glass on iOS 26, Material on Android).
export default function Tabs() {
  const scherm = { contentStyle: { backgroundColor: C.background }, disableAutomaticContentInsets: true } as const;
  return (
    <NativeTabs tintColor={C.primary} iconColor={{ default: C.muted, selected: C.primary }} backgroundColor={C.surface}
      labelStyle={{ default: { color: C.muted }, selected: { color: C.primary } }}>
      <NativeTabs.Trigger name="index" {...scherm}>
        <NativeTabs.Trigger.Label>Vandaag</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="fotos" {...scherm}>
        <NativeTabs.Trigger.Label>Foto&apos;s</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'photo.on.rectangle', selected: 'photo.on.rectangle.angled' }} md="photo_library" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="ritme" {...scherm}>
        <NativeTabs.Trigger.Label>Dagritme</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'clock', selected: 'clock.fill' }} md="schedule" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="meer" {...scherm}>
        <NativeTabs.Trigger.Label>Meer</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'ellipsis.circle', selected: 'ellipsis.circle.fill' }} md="more_horiz" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
