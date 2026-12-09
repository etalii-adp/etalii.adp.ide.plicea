/* What the modules of the IDE page read of their page when they are loaded, for a test that loads them in Node and
   draws nothing: an empty page. Imported before them. */
const element = (): Record<string, unknown> => ({
  dataset: {},
  style: {},
  classList: { add() {}, remove() {}, toggle() {} },
});
const store = new Map<string, string>();
Object.assign(globalThis, {
  document: { documentElement: element(), body: element(), addEventListener() {}, querySelector: () => null },
  window: globalThis,
  addEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});
