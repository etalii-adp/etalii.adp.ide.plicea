/* How the program stops where it is asked to (ADP-RUNTIME-008): Ctrl+C in its window, or what started it, as the desktop
   app, a service manager or a container. It takes no more requests, closes the connections of its pages and lets go of
   the folders it watches, and then ends. Asked a second time, or where that takes too long, it ends at once. */
import { log } from '../core/log';

/** How long stopping may take before the program ends all the same. */
const LONGEST_MS = 5000;

/** What of a process stopping needs, which a test stands in for. */
export interface Stoppable {
  on: (signal: 'SIGINT' | 'SIGTERM', heard: () => void) => unknown;
  exit: (code: number) => void;
}

/** Closes what was started when the process is asked to stop, and ends the process once that is done. */
export function closesOn(process: Stoppable, close: () => Promise<void>, longest = LONGEST_MS): void {
  let isStopping = false;
  const stop = (): void => {
    if (isStopping) {
      process.exit(1);
      return;
    }
    isStopping = true;
    const timer = setTimeout(() => {
      log.warn('workspace', 'Stopping took too long: the program ends as it is');
      process.exit(1);
    }, longest);
    close().then(
      () => {
        clearTimeout(timer);
        process.exit(0);
      },
      (error: unknown) => {
        clearTimeout(timer);
        log.error('workspace', 'The program could not be closed', error);
        process.exit(1);
      },
    );
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
