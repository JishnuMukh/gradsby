import { useSyncExternalStore } from 'react';

// Matches --breakpoint-wide in assets/theme.css.
const query = window.matchMedia('(min-width: 1100px)');

function subscribe(notify: () => void) {
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

/** Whether the map and the cost table sit side by side. Narrower windows stack them and scroll. */
export function useWideWindow(): boolean {
  return useSyncExternalStore(subscribe, () => query.matches);
}
