/* The inspector of Node.js, spoken to in the words of the Debug Adapter Protocol (Peter, 2026-12-21): a program of
   Node.js started with --inspect-wait waits for a debugger at a WebSocket of the loopback and is debugged in the Chrome
   DevTools Protocol (https://nodejs.org/en/learn/getting-started/debugging, https://chromedevtools.github.io/devtools-protocol/v8/),
   which this turns into what the IDE's debugging asks and is told (ide-debug): breakpoints by file and line, where the
   program stopped, its call stack, its scopes and their variables, evaluation, and steps. Each process of the program
   is a thread: npm, a shell's node and the program itself each wait for a debugger of their own, and each is attached,
   given the breakpoints and let run. A breakpoint in a file that is not loaded yet is found once it is.

   Lines count from 1 here and from 0 in the inspector; files are paths of the computer, as the inspector's file
   addresses (file:///) name them. Nothing here starts a process or opens a socket itself: connect is handed in. */
import { asText } from '../../../../core/platform/texts/as-text';
import { ignored } from '../../../../core/log';

/** What an inspector does not answer is let go, and written down. */
export const unsaid = ignored('library-nodejs/node-inspector');

/** What the inspector of a process answers and tells, as far as this reads it. */
export interface Cdp {
  readonly id?: number;
  readonly method?: string;
  readonly params?: Record<string, unknown>;
  readonly result?: Record<string, unknown>;
  readonly error?: { readonly message?: string };
}
/** A value as the inspector says it. */
export interface RemoteObject {
  readonly type: string;
  readonly subtype?: string;
  readonly className?: string;
  readonly value?: unknown;
  readonly unserializableValue?: string;
  readonly description?: string;
  readonly objectId?: string;
}
export interface CallFrame {
  readonly callFrameId: string;
  readonly functionName: string;
  readonly location: { readonly scriptId: string; readonly lineNumber: number; readonly columnNumber?: number };
  readonly url?: string;
  readonly scopeChain: ReadonlyArray<{ readonly type: string; readonly name?: string; readonly object: RemoteObject }>;
}
/** A connection to the inspector of a process, as ide-io opens one. */
export type Connect = (
  address: string,
  told: { message: (text: string) => void; closed: () => void },
) => Promise<{ send: (text: string) => void; close: () => void }>;

/* a process of the program, as its inspector is spoken to */
export interface Target {
  readonly id: number;
  name: string;
  send: (text: string) => void;
  close: () => void;
  next: number;
  readonly waiting: Map<number, { done: (result: Record<string, unknown>) => void; refuse: (error: Error) => void }>;
  readonly scripts: Map<string, string>;
  /* the breakpoints of the inspector, by the path of their file */
  readonly points: Map<string, string[]>;
  paused?: { readonly frames: readonly CallFrame[] } | undefined;
  /* what the last step or pause was, so that the next stop says it */
  asked?: 'step' | 'pause' | undefined;
  ran: boolean;
}

/* the lines of what the inspector writes to the errors of a process, which are no words of the program */
const CHATTER = [
  /^Debugger listening on ws:\/\//,
  /^For help, see: https:\/\/nodejs\.org/,
  /^Debugger attached\.$/,
  /^Waiting for the debugger to disconnect\.\.\.$/,
  /^Debugger ending on ws:\/\//,
];
/** Whether a line a process wrote to its errors is the inspector's own; the address it listens at where it says one. */
export function chatterOf(line: string): { readonly chatter: boolean; readonly address?: string } {
  const address = /^Debugger listening on (ws:\/\/\S+)/.exec(line.trim())?.[1];
  return { chatter: CHATTER.some(one => one.test(line.trim())), ...(address ? { address } : {}) };
}

/** A path of the computer as the file address the inspector names a script by. */
export function fileUrlOf(path: string): string {
  const slashed = path.replaceAll('\\', '/');
  const rooted = slashed.startsWith('/') ? slashed : `/${slashed}`;
  /* as Node.js writes it (url.pathToFileURL): the characters a path of a URL cannot hold, and %, are escaped */
  return `file://${rooted.replace(/[%\s"#<>?`{}^|[\]]/g, one => `%${one.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)}`;
}
/* the characters a regular expression gives a meaning of its own */
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** What the inspector names a file by, as a regular expression: a module of ECMAScript by its file address, one of
    CommonJS (as Node.js runs TypeScript with require) by its path. */
export const urlsOf = (path: string): string => `^(?:${escaped(fileUrlOf(path))}|${escaped(path)})$`;

/** The path of the computer a file address names, or the path a script of CommonJS is named by; undefined for what is
    no file, as node:internal modules. */
export function pathOfUrl(url: string | undefined): string | undefined {
  if (url && (url.startsWith('/') || /^[A-Za-z]:[\\/]/.test(url))) {
    return url;
  }
  if (!url?.startsWith('file://')) {
    return undefined;
  }
  const path = decodeURIComponent(url.slice('file://'.length));
  return /^\/[A-Za-z]:\//.test(path) ? path.slice(1).replaceAll('/', '\\') : path;
}

/** A value of the program in words, as a debugger shows it. */
export function valueOf(one: RemoteObject): string {
  if (one.unserializableValue !== undefined) {
    return one.unserializableValue;
  }
  switch (one.type) {
    case 'undefined':
      return 'undefined';
    case 'string':
      return JSON.stringify(one.value);
    case 'number':
    case 'boolean':
    case 'bigint':
      return asText(one.value ?? one.description);
    case 'function':
      return (one.description ?? 'function').split('\n')[0] ?? 'function';
    default:
      return one.subtype === 'null' ? 'null' : (one.description ?? one.className ?? one.type);
  }
}
/* the type of a value, as a debugger names it */
export const typeOf = (one: RemoteObject): string =>
  one.subtype === 'null' ? 'null' : one.type === 'object' ? (one.className ?? one.subtype ?? 'Object') : one.type;

/* the reason a stop is told by: the protocol's, from the inspector's */
export function reasonOf(
  reason: string,
  hit: readonly string[],
  asked: Target['asked'],
): 'breakpoint' | 'exception' | 'step' | 'pause' | 'entry' {
  if (reason === 'exception' || reason === 'promiseRejection') {
    return 'exception';
  }
  if (hit.length) {
    return 'breakpoint';
  }
  return reason === 'Break on start' ? 'entry' : (asked ?? 'pause');
}

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
