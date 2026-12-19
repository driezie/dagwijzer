import { type AndroidSymbol, type SFSymbol, SymbolView } from 'expo-symbols';

import { C, type Kleur } from '@/constants/theme';

/** One name per icon: SF Symbol on iOS, Material Symbol on Android and web (same set-up as Pootpad). */
export const ICONS = {
  home: { ios: 'house', md: 'home' },
  homeVol: { ios: 'house.fill', md: 'home' },
  person: { ios: 'person.crop.circle', md: 'account_circle' },
  photo: { ios: 'photo.on.rectangle', md: 'photo_library' },
  photoVol: { ios: 'photo.fill.on.rectangle.fill', md: 'photo_library' },
  camera: { ios: 'camera.fill', md: 'photo_camera' },
  clock: { ios: 'clock', md: 'schedule' },
  clockVol: { ios: 'clock.fill', md: 'schedule' },
  gear: { ios: 'gearshape', md: 'settings' },
  gearVol: { ios: 'gearshape.fill', md: 'settings' },
  chat: { ios: 'bubble.left', md: 'chat_bubble' },
  send: { ios: 'paperplane.fill', md: 'send' },
  chatVol: { ios: 'bubble.left.fill', md: 'chat_bubble' },
  live: { ios: 'play.rectangle', md: 'smart_display' },
  scherm: { ios: 'display', md: 'desktop_windows' },
  frame: { ios: 'photo.artframe', md: 'filter_frames' },
  qr: { ios: 'qrcode.viewfinder', md: 'qr_code_scanner' },
  keyboard: { ios: 'keyboard', md: 'keyboard' },
  bolt: { ios: 'bolt.fill', md: 'bolt' },
  check: { ios: 'checkmark.circle.fill', md: 'check_circle' },
  cross: { ios: 'xmark.circle.fill', md: 'cancel' },
  pending: { ios: 'hourglass', md: 'hourglass_top' },
  wifiOff: { ios: 'wifi.slash', md: 'wifi_off' },
  chevron: { ios: 'chevron.right', md: 'chevron_right' },
  back: { ios: 'chevron.left', md: 'chevron_left' },
  plus: { ios: 'plus', md: 'add' },
  zoomIn: { ios: 'plus.magnifyingglass', md: 'zoom_in' },
  zoomUit: { ios: 'minus.magnifyingglass', md: 'zoom_out' },
  bell: { ios: 'bell', md: 'notifications' },
  palette: { ios: 'paintpalette', md: 'palette' },
  wrench: { ios: 'wrench.and.screwdriver', md: 'build' },
  calendar: { ios: 'calendar', md: 'calendar_today' },
  calendarVol: { ios: 'calendar.circle.fill', md: 'event' },
  list: { ios: 'list.bullet.rectangle', md: 'list_alt' },
  phone: { ios: 'iphone', md: 'smartphone' },
  lock: { ios: 'lock', md: 'lock' },
  faceid: { ios: 'faceid', md: 'fingerprint' },
  server: { ios: 'server.rack', md: 'dns' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', md: 'logout' },
  share: { ios: 'square.and.arrow.up', md: 'ios_share' },
  link: { ios: 'link', md: 'link' },
  trash: { ios: 'trash', md: 'delete' },
  eye: { ios: 'eye', md: 'visibility' },
  eyeOff: { ios: 'eye.slash', md: 'visibility_off' },
  sun: { ios: 'sun.max.fill', md: 'wb_sunny' },
  moon: { ios: 'moon.zzz.fill', md: 'bedtime' },
  heart: { ios: 'heart.fill', md: 'favorite' },
  info: { ios: 'info.circle', md: 'info' },
  refresh: { ios: 'arrow.clockwise', md: 'refresh' },
  close: { ios: 'xmark', md: 'close' },
  more: { ios: 'ellipsis', md: 'more_horiz' },
  camera2: { ios: 'camera', md: 'photo_camera' },
  download: { ios: 'arrow.down.circle', md: 'download' },
  wifi: { ios: 'wifi', md: 'wifi' },
} satisfies Record<string, { ios: SFSymbol; md: AndroidSymbol }>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, kleur = 'ink', label }: { name: IconName; size?: number; kleur?: Kleur; label?: string }) {
  const i = ICONS[name];
  return (
    <SymbolView
      name={{ ios: i.ios, android: i.md, web: i.md }}
      size={size}
      tintColor={C[kleur]}
      {...(label ? { accessible: true, accessibilityLabel: label } : { importantForAccessibility: 'no-hide-descendants' as const })}
    />
  );
}
