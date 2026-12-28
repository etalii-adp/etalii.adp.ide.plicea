/* What Plicea writes down of itself, for whoever looks into why something happened: the one place a record is made,
   in the pages, the storage and the program alike. A record has a level, where it was made, a few words, and what it
   is about: an error, or a value. Nothing a person keeps is in one: no password, no sign-in and no content of a file.

   Where the records go is said once by what starts (`logsTo`): the program writes them as lines of JSON to its error
   output (src/service/logging.ts), and a page hands those from `warn` on to the browser's console, which is
   what stands until something else is said. A record under the level that is kept costs one comparison. */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

export interface LogRecord {
  /* when it was made, in milliseconds since 1970 */
  at: number;
  level: LogLevel;
  /* the part that made it, as a path of words: `workspace/git`, `storage/link` */
  where: string;
  words: string;
  /* the error it is about as its name, message and stack, or a value that is written as JSON */
  about?: unknown;
}
export type LogSink = (record: LogRecord) => void;

/* an error as what can be written: what it is called, what it says and where it was thrown */
export function aboutOf(value: unknown): unknown {
  if (!(value instanceof Error)) {
    return value;
  }
  const code = (value as { code?: unknown }).code;
  return { name: value.name, message: value.message, ...(code === undefined ? {} : { code }), stack: value.stack };
}

/* a record as the browser's console shows it: the one place the pages write to it */
const toConsole: LogSink = record => {
  // oxlint-disable-next-line no-console
  console[record.level](`[${record.where}] ${record.words}`, ...(record.about === undefined ? [] : [record.about]));
};

let sink: LogSink = toConsole;
let least = LOG_LEVELS.indexOf('warn');

/* says where the records go from now on, and from which level on they are kept */
export function logsTo(to: LogSink, from: LogLevel = 'info'): void {
  sink = to;
  least = LOG_LEVELS.indexOf(from);
}
/* the level a word names, as a setting or an environment gives it; nothing where it names none */
export const logLevelOf = (word: string | undefined): LogLevel | undefined =>
  LOG_LEVELS.find(level => level === word?.toLowerCase());

function record(level: LogLevel, where: string, words: string, about?: unknown): void {
  if (LOG_LEVELS.indexOf(level) < least) {
    return;
  }
  try {
    sink({ at: Date.now(), level, where, words, ...(about === undefined ? {} : { about: aboutOf(about) }) });
    /* oxlint-disable-next-line plicea/no-silent-catch -- this is the record itself: there is nowhere to write that it failed */
  } catch {
    /* a record that cannot be written stops nothing */
  }
}

export const log = {
  debug: (where: string, words: string, about?: unknown): void => {
    record('debug', where, words, about);
  },
  info: (where: string, words: string, about?: unknown): void => {
    record('info', where, words, about);
  },
  warn: (where: string, words: string, about?: unknown): void => {
    record('warn', where, words, about);
  },
  error: (where: string, words: string, about?: unknown): void => {
    record('error', where, words, about);
  },
};

/* What takes an error that is meant to stop nothing, in place of `() => undefined`: the error is written down at
   `debug`, where it was let go, and nothing is given back. `promise.catch(ignored('storage/link'))`. */
export const ignored =
  (where: string) =>
  (error: unknown): undefined => {
    record('debug', where, 'An error was let go', error);
    return undefined;
  };
