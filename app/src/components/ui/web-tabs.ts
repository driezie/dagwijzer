// On the web (only used to look at the app on a pc) expo-router draws the tabs as a floating bar at the
// top (top 24, 40 high) over the content. Tab screens make room for it; on iOS and Android this is 0.
import { useSegments } from 'expo-router';
import { Platform } from 'react-native';

export const WEB_TABBALK = 72; // 24 + 40 + 8

export function useWebTabRuimte() {
  const segmenten = useSegments() as string[];
  return Platform.OS === 'web' && segmenten[0] === '(tabs)' ? WEB_TABBALK : 0;
}
