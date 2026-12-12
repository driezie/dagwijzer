// The settings list as real native UI from @expo/ui: SwiftUI's Form on iOS (the look of the
// Settings app, with grouped sections and native row highlighting), Jetpack Compose on Android and
// plain React DOM on the web (where a bare string as trailing content needs its own Text). Icons are coloured tiles like in the iOS Settings app.
import { FieldGroup, Host, ListItem, Text } from '@expo/ui';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';

import { T } from '@/components/ui';

import { IconTile } from '@/components/ui/kit';
import type { IconName } from '@/components/ui/icon';
import { lijstModifiers } from '@/components/lijst-stijl';
import { C, type Kleur } from '@/constants/theme';

export type InstellingRij = {
  titel: string; sub?: string; icon: IconName; tegel: Kleur; onPress?: () => void; waarde?: string; gevaar?: boolean;
};
export type InstellingSectie = { titel?: string; voet?: string; rijen: InstellingRij[] };

export function InstellingenLijst({ secties, kop }: { secties: InstellingSectie[]; kop?: ReactNode }) {
  return (
    <Host style={{ flex: 1, backgroundColor: C.background }} colorScheme="light">
      <FieldGroup modifiers={lijstModifiers}>
        {kop}
        {secties.map((s, i) => (
          <FieldGroup.Section key={s.titel ?? i} title={s.titel}>
            {s.rijen.map((r) => (
              <ListItem
                key={r.titel}
                onPress={r.onPress}
                supportingText={r.sub}
                leading={<IconTile icon={r.icon} bg={r.tegel} kleur="onPrimary" size={30} />}
                trailing={r.waarde && Platform.OS === 'web' ? <T v="body" kleur={C.muted}>{r.waarde}</T> : r.waarde}
                colors={r.gevaar ? { contentColor: C.badInk } : undefined}>
                <Text textStyle={r.gevaar ? { color: C.badInk } : undefined}>{r.titel}</Text>
              </ListItem>
            ))}
            {s.voet ? <FieldGroup.SectionFooter><Text>{s.voet}</Text></FieldGroup.SectionFooter> : null}
          </FieldGroup.Section>
        ))}
      </FieldGroup>
    </Host>
  );
}
