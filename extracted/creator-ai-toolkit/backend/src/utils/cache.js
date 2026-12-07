// Minimal in-process TTL cache.
export function createTtlCache(ttlMs) {
  const store = new Map();
  return {
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (hit.exp < Date.now()) {
        store.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value) {
      store.set(key, { value, exp: Date.now() + ttlMs });
      return value;
    },
    delete(key) { store.delete(key); },
    clear() { store.clear(); },
  };
}
