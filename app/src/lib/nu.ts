import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * The current time as state, so date and greeting stay right while the app stays open for days.
 * Ticks on the minute and whenever the app comes back to the foreground. Pass the result into
 * date helpers: a bare `new Date()` in render gets memoised by the React Compiler.
 */
export function useNu(): Date {
  const [nu, setNu] = useState(() => new Date());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tik = () => {
      setNu(new Date());
      t = setTimeout(tik, 60000 - (Date.now() % 60000) + 50);
    };
    t = setTimeout(tik, 60000 - (Date.now() % 60000) + 50);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setNu(new Date()); });
    return () => { clearTimeout(t); sub.remove(); };
  }, []);
  return nu;
}
