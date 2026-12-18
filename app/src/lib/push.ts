// Push notifications (docs/API.md §6). Nothing runs at startup (Pootpad learnt that the hard way, expo#52216):
// expo-notifications is loaded only when the user opens "Meldingen" or taps a switch, and every native call
// has a timeout. The hub sends the pushes; the app only registers its Expo push token and preferences.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { hub } from './api';
import type { Meldingen } from './types';

let N: typeof import('expo-notifications') | null = null;
let luistert = false;

const metLimiet = <T,>(p: Promise<T>, ms = 8000) =>
  Promise.race([p, new Promise<never>((_, nee) => setTimeout(() => nee(new Error('timeout')), ms))]);

async function laad() {
  if (Platform.OS === 'web') return null;
  if (!N) {
    N = await import('expo-notifications');
    N.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('standaard', { name: 'NuenZo', importance: N.AndroidImportance.HIGH });
    }
  }
  return N;
}

/** Opens the screen a push points to; only paths inside the app. */
export async function luisterNaarMeldingen() {
  const n = await laad();
  if (!n || luistert) return;
  luistert = true;
  const open = (data: unknown) => {
    const url = (data as { url?: unknown } | null)?.url;
    if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) router.push(url as never);
  };
  n.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
  const laatste = await metLimiet(n.getLastNotificationResponseAsync(), 4000).catch(() => null);
  if (laatste) open(laatste.notification.request.content.data);
}

/** A notification on this phone only, made by the app itself. Only when notifications are already allowed: never asks. */
export async function meldOpDezeTelefoon(titel: string, tekst: string) {
  const n = await laad();
  if (!n || !Device.isDevice) return;
  const p = await metLimiet(n.getPermissionsAsync()).catch(() => null);
  if (!p?.granted) return;
  await metLimiet(n.scheduleNotificationAsync({
    content: { title: titel, body: tekst, sound: 'default' },
    trigger: Platform.OS === 'android' ? { channelId: 'standaard' } : null,
  }));
}

export type PushToestand = 'aan' | 'uit' | 'geweigerd' | 'niet-mogelijk';

export async function pushToestand(): Promise<PushToestand> {
  const n = await laad();
  if (!n || !Device.isDevice) return 'niet-mogelijk';
  const p = await metLimiet(n.getPermissionsAsync()).catch(() => null);
  if (!p) return 'niet-mogelijk';
  if (p.status === 'denied') return 'geweigerd';
  return p.granted ? 'aan' : 'uit';
}

/** Asks permission (once), gets the Expo push token and gives it to the hub with the chosen kinds. */
/** What a new account starts with, the same as the hub's default: the rest is off for now (Jelte, 18 December 2026). */
export const STANDAARD_MELDINGEN: Meldingen = {
  antwoord: true, gelezen: true, foto: true, bericht: true,
  storing: false, batterij: false, agenda: false, slaap: false, meekijken: false,
};

export async function zetPushAan(meldingen: Meldingen) {
  const n = await laad();
  if (!n || !Device.isDevice) throw new Error('Meldingen werken alleen op een echte telefoon.');
  let p = await metLimiet(n.getPermissionsAsync());
  if (!p.granted) p = await metLimiet(n.requestPermissionsAsync(), 60000);
  if (!p.granted) throw new Error('Meldingen staan uit voor NuenZo. Zet ze aan in de instellingen van je telefoon.');
  const projectId = (Constants.expoConfig?.extra?.eas?.projectId as string | undefined) ?? Constants.easConfig?.projectId;
  let token: string;
  try {
    token = (await metLimiet(n.getExpoPushTokenAsync(projectId ? { projectId } : undefined))).data;
  } catch {
    throw new Error('Meldingen werken pas in de eigen app (een build), niet in Expo Go.');
  }
  await hub('/api/app/push', { token, meldingen });
  void luisterNaarMeldingen();
}

export async function zetPushUit(meldingen: Meldingen) {
  await hub('/api/app/push', { token: null, meldingen });
}

/** Changes the kinds without touching the token (the hub needs the token in every call). */
export async function bewaarSoorten(meldingen: Meldingen, aan: boolean) {
  if (aan) return zetPushAan(meldingen);
  return zetPushUit(meldingen);
}
