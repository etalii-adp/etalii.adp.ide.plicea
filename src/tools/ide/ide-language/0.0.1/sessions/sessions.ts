/* The language services that run, one for each project and language (etalii.adp spec 126, FR-005 to FR-011): started
   when a file of its language is first opened or asked about, told the text of the files as they are typed, asked what
   the editor shows, and ended when nobody asked it anything for a while or its project is closed. What it finds is told
   to the service's Problems (ToolServiceHost.found), so everyone who has the project open sees it, and what is marked
   in a file is told to the pages under the topic LANGUAGE.

   A language service that is a program is spoken to in the Language Server Protocol (lsp.ts). Files are named by their
   address from the project's root, with forward slashes; the paths of the computer stay here. Lines and columns are
   from 1 here and from 0 in the protocol, whose columns count as JavaScript's strings do. */
import type { FoundInFile, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  LANGUAGE,
  type LanguageMark,
  type LanguageOffer,
  type LanguageSaid,
  type LanguageState,
  type LanguageTold,
} from '../served';
import type { Follows } from '../../../../../core/platform/service/follows';
import type { LspClient } from './lsp';
import { addressIn, pathOf } from '../../../ide-debug/0.0.1/public';

/* how long a language service nobody asks anything is kept, where its tool's settings say nothing: ten minutes */
export const IDLE_MS = 10 * 60_000;
/* how long it is given to start, and to end once asked */
export const START_MS = 60_000;
export const END_MS = 2000;
/* how often a program that ends by itself is started again within RESTART_WINDOW_MS, before it is left stopped */
export const MOST_RESTARTS = 3;
export const RESTART_WINDOW_MS = 3 * 60_000;
/* the files that are told to it as open at once: more are told as closed, the oldest first */
export const MOST_OPEN = 200;

/** What times a session: the clock, which a test replaces. */
export const clock = {
  now: (): number => Date.now(),
  later: (run: () => void, ms: number): (() => void) => {
    const timer = setTimeout(run, ms);
    return () => {
      clearTimeout(timer);
    };
  },
};

export interface Position {
  readonly line: number;
  readonly character: number;
}
export interface Range {
  readonly start: Position;
  readonly end: Position;
}
export interface Diagnostic {
  readonly range: Range;
  readonly severity?: number;
  readonly code?: number | string;
  readonly message: string;
  /* what the protocol says of how it shows: 1 for what is not needed, 2 for what is not to be used any more */
  readonly tags?: readonly number[];
}

/* what a session keeps of the host of the call that started it: what outlives the call */
type Kept = Pick<
  ToolServiceHost,
  | 'push'
  | 'found'
  | 'forgets'
  | 'follows'
  | 'io'
  | 'setting'
  | 'offered'
  | 'worker'
  | 'settingsSchemas'
  | 'ownName'
  | 'text'
  | 'names'
>;

export interface Session {
  readonly key: string;
  readonly said: LanguageSaid;
  readonly project: string;
  /* the folder its program runs in, and where that is from the project's root: empty for the project's own */
  readonly root: string;
  readonly at: string;
  host: Kept;
  state: LanguageState;
  why?: string | undefined;
  version?: string | undefined;
  pid?: number | undefined;
  client?: LspClient | undefined;
  stop?: (() => void) | undefined;
  offers: readonly LanguageOffer[];
  /* whether it tells what it finds itself, or is asked for it */
  pulls: boolean;
  /* what it asked to be asked for by name, beside or in place of what it finds unnamed: by the id it registered each
     under (a language service as Roslyn's keeps what a compiler finds and what a rule finds apart) */
  readonly sources: Map<string, string>;
  /* what it answered last of each file, by what it was asked for */
  readonly pulled: Map<string, Map<string, readonly Diagnostic[]>>;
  /* the files it was told are open, by their address, with the page's count of the text, the count it was told and
     the text it was told last */
  readonly open: Map<string, { version: number; text: string; told: number; toldText?: string | undefined }>;
  readonly marks: Map<string, readonly LanguageMark[]>;
  /* what it found in a file as it said it itself, which it is handed back where it is asked how to put it right */
  readonly raw: Map<string, readonly Diagnostic[]>;
  /* the files what it found in each file was found with, by the address of the file */
  readonly follows: Follows;
  /* the files a change touched that are still to be looked at again (again.ts), each as it was open then, and whether
     the file itself changed, and something else it was checked with */
  readonly again: Map<
    string,
    { readonly open: object | undefined; readonly itself: boolean; readonly beside: boolean }
  >;
  unagain?: (() => void) | undefined;
  looking?: Promise<void> | undefined;
  /* its project closed */
  over?: boolean;
  /* true where it takes the changes of a text as the pieces that changed, and not as the whole text */
  pieces: boolean;
  /* what it tells once it read the project, where it does: what it finds before is of a project it does not know yet,
     so it is not asked until then */
  until?: string | undefined;
  ununtil?: (() => void) | undefined;
  /* the wait after a change of one file, before the other open files are asked again */
  others?: ReturnType<typeof setTimeout> | undefined;
  /* who waits to hear what it found in a file, by the file's address */
  readonly looks: Map<string, () => void>;
  /* when it was started again after ending by itself */
  restarts: number[];
  starting?: Promise<void> | undefined;
  /* it was asked to end: its end is no failure */
  ending: boolean;
  unidle?: () => void;
  unfollow?: (() => void) | undefined;
  /* what its program wrote to its errors last */
  heard: string[];
  idleMs: number;
  /* true once a person trusted the project, where the language asks that (trust.ts) */
  trusted: () => Promise<boolean>;
}

const sessions = new Map<string, Session>();
/* the session of a language by its key */
export const sessionAt = (key: string): Session | undefined => sessions.get(key);
/* keeps the session of a language */
export const keepsSession = (key: string, value: Session): void => void sessions.set(key, value);
/* every session there is, by its key */
export const everySession = (): Iterable<[string, Session]> => sessions.entries();
/* the session of a language is over */
export const endsSession = (key: string): boolean => sessions.delete(key);
export const keyOf = (project: string, language: string, at: string): string => `${project}\n${language}\n${at}`;

/* ---- addresses, paths and the protocol's names of files ------------------------------------------------------------ */

/** A path of this computer as the protocol names a file. */
export function uriOf(path: string): string {
  const slashed = path.replaceAll('\\', '/');
  const whole = /^[A-Za-z]:/.test(slashed) ? `/${slashed}` : slashed;
  return `file://${whole
    .split('/')
    .map(part => encodeURIComponent(part).replace(/%3A/gi, ':'))
    .join('/')}`;
}
/** The path of this computer the protocol names a file by; undefined for what is no file. */
export function pathOfUri(uri: string, windows: boolean): string | undefined {
  if (!uri.startsWith('file://')) {
    return undefined;
  }
  let path: string;
  try {
    path = decodeURIComponent(uri.slice('file://'.length));
  } catch {
    return undefined;
  }
  if (/^\/[A-Za-z]:/.test(path)) {
    path = path.slice(1);
  }
  return windows ? path.replaceAll('/', '\\') : path;
}

export const isWindows = (root: string): boolean => /^[A-Za-z]:/.test(root) || root.includes('\\');
export const uriIn = (session: Session, address: string): string | undefined => {
  const path = pathOf({ root: session.root, at: session.at }, address);
  return path === undefined ? undefined : uriOf(path);
};
export const addressOf = (session: Session, uri: string): string | undefined => {
  const path = pathOfUri(uri, isWindows(session.root));
  const address = path === undefined ? undefined : addressIn(session.root, path);
  return address === undefined ? undefined : session.at ? `${session.at}/${address}` : address;
};

/* ---- what a session tells --------------------------------------------------------------------------------------- */

const SEVERITIES = ['error', 'error', 'warning', 'remark', 'remark'] as const;
const HINT = 4;
const [UNNEEDED, DEPRECATED] = [1, 2];
const markOf = ({ range, severity, code, message, tags }: Diagnostic): LanguageMark => ({
  severity: SEVERITIES[severity ?? 1] ?? 'error',
  message,
  line: range.start.line + 1,
  column: range.start.character + 1,
  endLine: range.end.line + 1,
  endColumn: range.end.character + 1,
  ...(code === undefined || code === '' ? {} : { code: String(code) }),
  ...(severity === HINT ? { hint: true } : {}),
  ...(tags?.includes(UNNEEDED) ? { unneeded: true } : {}),
  ...(tags?.includes(DEPRECATED) ? { deprecated: true } : {}),
});
/* what a language service found, each finding once: one that is asked by more than one name may say a finding under
   each of them */
function once(diagnostics: readonly Diagnostic[]): Diagnostic[] {
  const seen = new Set<string>();
  return diagnostics.filter(one => {
    const key = JSON.stringify([one.range, one.severity, one.code, one.message]);
    return !seen.has(key) && !!seen.add(key);
  });
}
const foundOf = ({ endLine, endColumn, ...mark }: LanguageMark): FoundInFile => ({ ...mark, endLine, endColumn });

/* Tells the pages how a language server is. */
export function tellState(session: Session, file?: string): void {
  const told: LanguageTold = {
    language: session.said.name,
    state: session.state,
    ...(file === undefined ? {} : { file, marks: session.marks.get(file) ?? [] }),
  };
  session.host.push(LANGUAGE, told);
}

/* What a program found in a file follows that file, and, where a page or a question had the program look at it, every
   file of its language: a program says not with which of them it found it. One that looks at every file of a project by
   itself does so again by itself. A file with nothing wrong is not followed: a program finds too many of them. What a
   built-in language service reads is known (builtin.ts). */
function follow(session: Session, file: string): void {
  if (!session.marks.has(file)) {
    session.follows.forget(file);
    return;
  }
  const following = session.follows.begin(file);
  following.reads(file);
  if (session.open.has(file)) {
    following.lists(
      session.at,
      path => path.includes('.') && !session.said.endings.some(ending => path.toLowerCase().endsWith(ending)),
    );
  }
}

/* what the language service found in a file, in place of what it found there before */
export function marked(session: Session, uri: string, diagnostics: readonly Diagnostic[]): void {
  const file = addressOf(session, uri);
  if (file === undefined) {
    return;
  }
  const found = once(diagnostics);
  const marks = found.map(markOf);
  const same = JSON.stringify(marks) === JSON.stringify(session.marks.get(file) ?? []);
  if (marks.length) {
    session.marks.set(file, marks);
    session.raw.set(file, found);
  } else {
    session.marks.delete(file);
    session.raw.delete(file);
  }
  if (!session.said.builtIn) {
    follow(session, file);
  }
  session.host.found?.(session.said.name, { [file]: marks.map(foundOf) });
  /* of a file no page shows, that is only looked at, the pages hear where something else was found in it */
  const asked = session.looks.get(file);
  if (!asked || !same) {
    tellState(session, file);
  }
  asked?.();
}
