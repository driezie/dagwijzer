// iOS: the native Form on the app's own warm background instead of the system grey, so the native
// lists match the rest of the app.
import { background, scrollContentBackground } from '@expo/ui/swift-ui/modifiers';

import { C } from '@/constants/theme';

export const lijstModifiers = [scrollContentBackground('hidden'), background(C.background)];
