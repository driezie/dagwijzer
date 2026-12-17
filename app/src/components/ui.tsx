// Screens, text and form fields: calm, flat, high contrast, 44 px minimum hit targets, 4 px grid.
// Cards, buttons and chips live in components/ui/kit.tsx (one set for the whole app).
import type { ReactNode } from 'react';
import {
  Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type TextProps, type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMelkglas } from '@/components/ui/glas';
import { Icon } from '@/components/ui/icon';
import { binnenOmhoog, schuif, weg } from '@/components/ui/motion';
import Animated from 'react-native-reanimated';
import { C, MaxWidth, Radius, Size, Space, stijlen, Type, type TypeVariant } from '@/constants/theme';

export function T({ v = 'body', kleur = C.ink, style, ...p }: TextProps & { v?: TypeVariant; kleur?: string }) {
  return <Text {...p} style={[Type[v] as TextStyle, { color: kleur }, style]} />;
}

/**
 * Scrollable screen. Spacing lives here and nowhere else: the blocks inside get Space.xl between them
 * (children never add their own outer margins), the title and intro sit together as one header.
 * - default: tab screen, large title under the status bar.
 * - `kop={false}`: pushed screen under a native header bar.
 * - `blad`: form sheet; smaller title with room for the grabber, same padding on every sheet.
 */
export function Scherm({ titel, intro, children, vernieuw, bezig = false, kop = true, blad = false }: {
  titel?: string; intro?: string; children: ReactNode; vernieuw?: () => void; bezig?: boolean; kop?: boolean; blad?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const boven = blad ? Space.xl : (kop ? insets.top : 0) + Space.lg;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.background }}
      contentContainerStyle={[s.scherm, { paddingTop: boven, paddingBottom: insets.bottom + Space.xxl }]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={vernieuw ? <RefreshControl refreshing={bezig} onRefresh={vernieuw} tintColor={C.primary} /> : undefined}
    >
      <View style={s.binnen}>
        {titel || intro ? (
          <View style={s.kop}>
            {titel ? <T v={blad ? 'title' : 'largeTitle'} accessibilityRole="header">{titel}</T> : null}
            {intro ? <T v="subhead" kleur={C.muted}>{intro}</T> : null}
          </View>
        ) : null}
        {children}
      </View>
    </ScrollView>
  );
}

/** A labelled control in a form: label, the control, an optional short explanation. */
export function Veldgroep({ label, uitleg, children }: { label: string; uitleg?: string; children: ReactNode }) {
  return (
    <View style={s.veldgroep}>
      <T v="subhead" style={{ fontWeight: '600' }}>{label}</T>
      {children}
      {uitleg ? <T v="footnote" kleur={C.muted}>{uitleg}</T> : null}
    </View>
  );
}

/** A list row that opens something. */
export function Rij({ titel, sub, onPress, rechts, laatste }: { titel: string; sub?: string; onPress?: () => void; rechts?: ReactNode; laatste?: boolean }) {
  const inhoud = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="body">{titel}</T>
        {sub ? <T v="footnote" kleur={C.muted}>{sub}</T> : null}
      </View>
      {rechts ?? (onPress ? <Icon name="chevron" size={14} kleur="muted" /> : null)}
    </>
  );
  const stijl = [s.rij, !laatste && s.rijLijn];
  if (!onPress) return <View style={stijl}>{inhoud}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={sub ? `${titel}, ${sub}` : titel} onPress={onPress}
      style={({ pressed }) => [...stijl, pressed && { opacity: 0.6 }]}>
      {inhoud}
    </Pressable>
  );
}

export function Veld({ label, uitleg, style, ...p }: TextInputProps & { label: string; uitleg?: string }) {
  return (
    <Veldgroep label={label} uitleg={uitleg}>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={C.muted}
        {...p}
        style={[s.veld, p.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: Space.md }, style]}
      />
    </Veldgroep>
  );
}

/** Inline feedback after an action: green for done, red for an error. Read out by screen readers. */
export function Melding({ tekst, fout }: { tekst?: string | null; fout?: boolean }) {
  if (!tekst) return null;
  return (
    <Animated.View key={tekst} entering={binnenOmhoog} exiting={weg} layout={schuif}
      accessibilityLiveRegion="polite" accessibilityRole="alert" style={[s.melding, { backgroundColor: fout ? C.badBg : C.okBg }]}>
      <T v="subhead" kleur={fout ? C.badInk : C.okInk}>{tekst}</T>
    </Animated.View>
  );
}

/** Segmented choice, for a few options (e.g. day parts or volume steps). */
export function Keuze<W extends string | number>({ opties, waarde, kies, label }: {
  opties: { waarde: W; label: string }[]; waarde: W; kies: (w: W) => void; label: string;
}) {
  const melk = useMelkglas();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.keuze}>
      {opties.map((o) => {
        const aan = o.waarde === waarde;
        return (
          <Pressable key={String(o.waarde)} accessibilityRole="radio" accessibilityState={{ checked: aan }} accessibilityLabel={o.label}
            onPress={() => kies(o.waarde)} style={[s.keuzeOptie, aan ? { backgroundColor: C.primary, borderColor: C.primary } : melk]}>
            <T v="subhead" kleur={aan ? C.onPrimary : C.ink} style={{ fontWeight: '600' }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export const s = stijlen(() => ({
  scherm: { paddingHorizontal: Space.lg },
  binnen: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', gap: Space.xl },
  kop: { gap: Space.xs },
  veldgroep: { gap: Space.sm },
  rij: { minHeight: Size.tap + Space.md, flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.sm },
  rijLijn: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  // Every text field looks like the one on Berichten: white, a thin dark edge, round ends (feedback 17 December 2026).
  // 10 + 22 + 10 + the two 1 px borders = 44: one line is exactly a tap target high.
  veld: {
    minHeight: Size.tap, borderWidth: 1, borderColor: C.muted, borderRadius: Radius.glas, backgroundColor: C.surface,
    paddingHorizontal: Space.lg, paddingVertical: 10, fontSize: 17, color: C.ink,
  },
  melding: { padding: Space.md, borderRadius: Radius.md },
  keuze: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  keuzeOptie: { minHeight: Size.tap, minWidth: Size.tap, paddingHorizontal: Space.lg, borderRadius: Radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
}));
