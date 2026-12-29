import type { ToolHost } from '../../../../../../core/client/portal/tool/kit';

const LOOK_MS = 250;
const WAIT_MS = 5000;

/** Answers what it looks at once that is there, or once a few seconds passed: items are found by a search that is
    answered later, and files are read when first asked for, so it looks again whenever a document arrives and every little
    while. */
export function onceThere<T>(host: ToolHost, look: () => T, there: (now: T) => boolean): Promise<T> {
  const now = look();
  if (there(now)) {
    return Promise.resolve(now);
  }
  return new Promise(resolve => {
    const started = Date.now();
    const again = (): void => {
      const read = look();
      if (!there(read) && Date.now() - started < WAIT_MS) {
        return;
      }
      clearInterval(timer);
      stop();
      resolve(read);
    };
    const timer = setInterval(again, LOOK_MS);
    const stop = host.hierarchy.onArrive(again);
  });
}
