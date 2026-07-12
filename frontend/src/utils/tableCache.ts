// Module-level (outside React) in-memory cache. Survives component unmount/remount as long as
// the browser tab stays open — used so a table's fetched rows and UI state (filters/sort/scroll)
// don't disappear when the user navigates to another page and comes back.

const store = new Map<string, unknown>();

export function getCached<T>(key: string): T | undefined {
  return store.get(key) as T | undefined;
}

export function setCached<T>(key: string, value: T): void {
  store.set(key, value);
}

export function clearCached(key: string): void {
  store.delete(key);
}

export function clearCachedPrefix(prefix: string): void {
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) store.delete(k);
  }
}
