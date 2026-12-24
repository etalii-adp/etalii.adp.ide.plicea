/* The Web Locks API as far as lightning-fs asks it (navigator.locks.request with ifAvailable, signal and steal), for the
   tests that run the online version's file system in Node, which has no such API: a lock is held until its callback's
   promise settles, and the next asker of its name waits for that. */
type Grant = (lock: { name: string } | null) => unknown;
interface Asked {
  ifAvailable?: boolean;
  signal?: AbortSignal;
  steal?: boolean;
}

/* Keeps lightning-fs's lock timers from holding a test's process open after its tests are done. */
export function installLocks(): void {
  /* lightning-fs gives up waiting for a lock after ten minutes, with a timer it never clears; such a timer must not
     keep the test's process alive after its tests are done */
  const set = globalThis.setTimeout;
  globalThis.setTimeout = ((run: () => void, ms?: number, ...rest: unknown[]) => {
    const timer = set(run, ms, ...rest);
    if ((ms ?? 0) >= 60_000) {
      (timer as unknown as { unref(): void }).unref();
    }
    return timer;
  }) as typeof setTimeout;
  const scope = globalThis as unknown as { navigator?: { locks?: unknown } };
  if ((scope.navigator as { locks?: unknown } | undefined)?.locks) {
    return;
  }
  const held = new Map<string, Promise<unknown>>();
  const request = (name: string, asked: Asked | Grant, granted?: Grant): Promise<unknown> => {
    const options = typeof asked === 'function' ? {} : asked;
    const grant = (typeof asked === 'function' ? asked : granted) as Grant;
    const before = held.get(name);
    if (before && options.ifAvailable && !options.steal) {
      return Promise.resolve(grant(null));
    }
    const turn = (before && !options.steal ? before.catch(() => {}) : Promise.resolve()).then(() => grant({ name }));
    const settled = turn.finally(() => {
      if (held.get(name) === settled) {
        held.delete(name);
      }
    });
    held.set(name, settled);
    return turn;
  };
  Object.defineProperty(scope.navigator ?? (scope.navigator = {}), 'locks', { value: { request }, configurable: true });
}
