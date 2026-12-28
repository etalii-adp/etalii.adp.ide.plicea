/* What the About dialog says of where Plicea runs and when it was built (about.ts), from what it is given alone, so that
   a test gives it what a browser would. */

/* where the page runs, from what the browser says of itself: the desktop app with its Electron and Chromium, or the
   browser with its version, and the system */
export function runtimeOf(agent: string, app: boolean): string {
  const version = (name: string) => new RegExp(`${name}/([\\d.]+)`).exec(agent)?.[1];
  const system = agent.includes('Windows')
    ? 'Windows'
    : /Mac OS X|Macintosh/.test(agent)
      ? 'macOS'
      : agent.includes('Android')
        ? 'Android'
        : /iPhone|iPad/.test(agent)
          ? 'iOS'
          : /Linux|X11/.test(agent)
            ? 'Linux'
            : 'an unknown system';
  if (app) {
    return `Desktop app on ${system}, Electron ${version('Electron') ?? 'unknown'}, Chromium ${version('Chrome') ?? 'unknown'}`;
  }
  const browser = version('Edg')
    ? `Microsoft Edge ${version('Edg')}`
    : version('Firefox')
      ? `Firefox ${version('Firefox')}`
      : version('Chrome')
        ? `Chrome ${version('Chrome')}`
        : version('Safari')
          ? `Safari ${version('Version') ?? version('Safari')}`
          : 'a browser';
  return `${browser} on ${system}`;
}

/* a day of the build as people read it: 7 December 2026 */
export const dayOf = (iso: string): string => {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) {
    return iso;
  }
  const months = 'January February March April May June July August September October November December'.split(' ');
  return `${day} ${months[month - 1]} ${year}`;
};
