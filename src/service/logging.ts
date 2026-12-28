/* The program's records (src/core/log.ts): each a line of JSON on its error output, so that its own output stays what it
   says of where it listens. PLICEA_LOG names the level they are kept from (debug, info, warn or error; info where it
   names none). What nobody caught is written down too: a promise that was rejected and never taken leaves the program
   running, as one call that failed says nothing of the others; an error that was thrown past everything leaves it in a
   state nobody knows, so it is written down and the program ends. */
import { logLevelSet } from '../core/environment';
import { log, logLevelOf, logsTo, type LogRecord } from '../core/log';

const line = (record: LogRecord): string => {
  const { at, ...rest } = record;
  try {
    return JSON.stringify({ at: new Date(at).toISOString(), ...rest });
  } catch {
    return JSON.stringify({ at: new Date(at).toISOString(), level: rest.level, where: rest.where, words: rest.words });
  }
};

/* starts the program's records, and takes what nobody caught; called once, before anything else is started */
export function startLogging(
  write: (text: string) => void = text => void process.stderr.write(text),
  level: string | undefined = logLevelSet(),
): void {
  logsTo(
    record => {
      write(line(record) + '\n');
    },
    logLevelOf(level) ?? 'info',
  );
  process.on('unhandledRejection', reason => {
    log.error('workspace', 'A promise was rejected and nobody took it', reason);
  });
  process.on('uncaughtException', error => {
    log.error('workspace', 'An error was thrown past everything: the program ends', error);
    process.exitCode = 1;
    /* what is written is on its way out before the program is: the error output of a program is written at once */
    process.exit(1);
  });
}
