/* The language services that run, one for each project and language (etalii.adp spec 126, FR-005 to FR-011): started
   when a file of its language is first opened or asked about, told the text of the files as they are typed, asked what
   the editor shows, and ended when nobody asked it anything for a while or its project is closed. What it finds is told
   to the service's Problems (ToolServiceHost.found), so everyone who has the project open sees it, and what is marked
   in a file is told to the pages under the topic LANGUAGE.

   A language service that is a program is spoken to in the Language Server Protocol (lsp.ts). Files are named by their
   address from the project's root, with forward slashes; the paths of the computer stay here. Lines and columns are
   from 1 here and from 0 in the protocol, whose columns count as JavaScript's strings do. */
import type { FoundInFile, ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { DapReader, addressIn, dapFrame, pathOf } from '../../ide-debug/0.0.1/public';
import { type BuiltInMessage, builtInService } from './builtin';
import { LspClient, Unanswered } from './lsp';
import { io } from './tool';
import {
  LANGUAGE,
  LANGUAGE_OFFERS,
  type LanguageBuiltIn,
  type LanguageMark,
  type LanguageOffer,
  type LanguageSaid,
  type LanguageState,
  type LanguageStateOf,
  type LanguageTrust,
  type LanguageTold,
} from './served';

/* how long a language service nobody asks anything is kept, where its tool's settings say nothing: ten minutes */
export const IDLE_MS = 10 * 60_000;
/* how long it is given to start, and to end once asked */
const START_MS = 60_000;
const END_MS = 2000;
/* how often a program that ends by itself is started again within RESTART_WINDOW_MS, before it is left stopped */
export const MOST_RESTARTS = 3;
const RESTART_WINDOW_MS = 3 * 60_000;
/* the files that are told to it as open at once: more are told as closed, the oldest first */
const MOST_OPEN = 200;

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

interface Position {
  readonly line: number;
  readonly character: number;
}
interface Range {
  readonly start: Position;
  readonly end: Position;
}
interface Diagnostic {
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
  'push' | 'found' | 'forgets' | 'follows' | 'io' | 'setting' | 'offered' | 'worker' | 'settingsSchemas'
>;

interface Session {
  readonly key: string;
  readonly said: LanguageSaid;
  readonly project: string;
  /* the folder its program runs in, and where that is from the project's root: empty for the project's own */
  readonly root: string;
  readonly at: string;
  host: Kept;
  state: LanguageState;
  why?: string;
  version?: string;
  pid?: number;
  client?: LspClient;
  stop?: () => void;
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
  readonly open: Map<string, { version: number; text: string; told: number; toldText?: string }>;
  readonly marks: Map<string, readonly LanguageMark[]>;
  /* what it found in a file as it said it itself, which it is handed back where it is asked how to put it right */
  readonly raw: Map<string, readonly Diagnostic[]>;
  /* true where it takes the changes of a text as the pieces that changed, and not as the whole text */
  pieces: boolean;
  /* what it tells once it read the project, where it does: what it finds before is of a project it does not know yet,
     so it is not asked until then */
  until?: string;
  ununtil?: () => void;
  /* the wait after a change of one file, before the other open files are asked again */
  others?: ReturnType<typeof setTimeout>;
  /* who waits to hear what it found in a file, by the file's address */
  readonly looks: Map<string, () => void>;
  /* when it was started again after ending by itself */
  restarts: number[];
  starting?: Promise<void>;
  /* it was asked to end: its end is no failure */
  ending: boolean;
  unidle?: () => void;
  unfollow?: () => void;
  /* what its program wrote to its errors last */
  heard: string[];
  idleMs: number;
  /* true once a person trusted the project, where the language asks that (trust.ts) */
  trusted: () => Promise<boolean>;
}

const sessions = new Map<string, Session>();
const keyOf = (project: string, language: string, at: string): string => `${project}\n${language}\n${at}`;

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

const isWindows = (root: string): boolean => /^[A-Za-z]:/.test(root) || root.includes('\\');
const uriIn = (session: Session, address: string): string | undefined => {
  const path = pathOf({ root: session.root, at: session.at }, address);
  return path === undefined ? undefined : uriOf(path);
};
const addressOf = (session: Session, uri: string): string | undefined => {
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

function tellState(session: Session, file?: string): void {
  const told: LanguageTold = {
    language: session.said.name,
    state: session.state,
    ...(file === undefined ? {} : { file, marks: session.marks.get(file) ?? [] }),
  };
  session.host.push(LANGUAGE, told);
}

/* what the language service found in a file, in place of what it found there before */
function marked(session: Session, uri: string, diagnostics: readonly Diagnostic[]): void {
  const file = addressOf(session, uri);
  if (file === undefined) {
    return;
  }
  const found = once(diagnostics);
  const marks = found.map(markOf);
  if (marks.length) {
    session.marks.set(file, marks);
    session.raw.set(file, found);
  } else {
    session.marks.delete(file);
    session.raw.delete(file);
  }
  session.host.found?.(session.said.name, { [file]: marks.map(foundOf) });
  tellState(session, file);
  session.looks.get(file)?.();
}

/* takes away all it found, as when it is switched off or stopped */
function unmarked(session: Session): void {
  const files = [...session.marks.keys()];
  session.marks.clear();
  session.raw.clear();
  session.host.forgets?.(session.said.name);
  for (const file of files) {
    tellState(session, file);
  }
}

/* ---- starting and ending ---------------------------------------------------------------------------------------- */

/* how many lines of what a program wrote to its errors are kept */
const MOST_HEARD = 60;
/** Why a program ended, as far as what it wrote to its errors says it: the line that names what went wrong, which is
    the last one that is no line of a stack and not only the report that a part of it ended; a program that crashed
    writes its error first, and where it went wrong after it. Nothing where it wrote nothing. */
export function causeOf(heard: readonly string[]): string | undefined {
  const lines = heard.map(line => line.trim()).filter(line => line && !/^(at |--- |\^|File "|in )/.test(line));
  const named = [...lines]
    .reverse()
    .find(line => /exception|error|fatal|panic|abort|cannot|could not|failed/i.test(line));
  return (named ?? lines.at(-1))?.slice(0, 400);
}

const offersOf = (capabilities: Record<string, unknown>): LanguageOffer[] => {
  const has: Record<LanguageOffer, unknown> = {
    describe: capabilities.hoverProvider,
    complete: capabilities.completionProvider,
    definition: capabilities.definitionProvider,
    uses: capabilities.referencesProvider,
    rename: capabilities.renameProvider,
    fix: capabilities.codeActionProvider,
  };
  return LANGUAGE_OFFERS.filter(one => !!has[one]);
};

/* what the editor of Plicea can do with what a language service answers */
const CAPABILITIES = {
  general: { positionEncodings: ['utf-16'] },
  textDocument: {
    synchronization: { didSave: false, willSave: false, dynamicRegistration: false },
    publishDiagnostics: { relatedInformation: false, tagSupport: { valueSet: [1, 2] } },
    diagnostic: { dynamicRegistration: true },
    hover: { contentFormat: ['plaintext', 'markdown'] },
    completion: { completionItem: { snippetSupport: false, documentationFormat: ['plaintext', 'markdown'] } },
    definition: { linkSupport: false },
    references: {},
    rename: { prepareSupport: false },
    codeAction: {
      dynamicRegistration: false,
      codeActionLiteralSupport: { codeActionKind: { valueSet: ['quickfix', 'refactor', 'source'] } },
      dataSupport: true,
      resolveSupport: { properties: ['edit'] },
    },
  },
  workspace: {
    configuration: true,
    diagnostics: { refreshSupport: true },
    workspaceFolders: true,
    workspaceEdit: { documentChanges: true },
    didChangeWatchedFiles: { dynamicRegistration: false },
  },
  window: { workDoneProgress: false },
} as const;

function touch(session: Session): void {
  session.unidle?.();
  session.unidle = clock.later(() => {
    if (session.state === 'running') {
      end(session, 'resting');
    }
  }, session.idleMs);
}

/* how the protocol names a language service that takes the changes of a text as the pieces that changed */
const INCREMENTAL = 2;
/* how long a language service is waited for to say it read the project, before it is asked what it finds anyway */
const READ_MS = 90_000;
/* the language service read the project: what it finds from now on is of the project, and it is asked */
function projectRead(session: Session): void {
  if (!session.until) {
    return;
  }
  session.until = undefined;
  session.ununtil?.();
  session.ununtil = undefined;
  pullOpen(session);
}

/* notes what a language service asks to be asked for by name, or no longer */
function registered(session: Session, on: boolean, params: unknown): void {
  const said = params as {
    registrations?: Array<{ id?: string; method?: string; registerOptions?: { identifier?: string } }>;
    unregisterations?: Array<{ id?: string; method?: string }>;
  };
  let changed = false;
  for (const one of (on ? said.registrations : said.unregisterations) ?? []) {
    if (one.method !== 'textDocument/diagnostic' || !one.id) {
      continue;
    }
    if (on) {
      session.sources.set(
        one.id,
        (one as { registerOptions?: { identifier?: string } }).registerOptions?.identifier ?? '',
      );
    } else {
      session.sources.delete(one.id);
    }
    changed = true;
  }
  if (changed) {
    session.pulls = true;
    pullOpen(session);
  }
}

/* what it answers the program where the program asks */
function asked(session: Session, method: string, params: unknown): unknown {
  switch (method) {
    case 'workspace/configuration':
      return ((params as { items?: Array<{ section?: string }> }).items ?? []).map(
        item => session.said.program?.configuration?.(item.section) ?? null,
      );
    case 'workspace/workspaceFolders':
      return [{ uri: uriOf(session.root), name: session.root.split(/[\\/]/).pop() ?? '' }];
    case 'client/registerCapability':
    case 'client/unregisterCapability':
      registered(session, method === 'client/registerCapability', params);
      return null;
    case 'window/workDoneProgress/create':
    case 'workspace/semanticTokens/refresh':
    case 'workspace/inlayHint/refresh':
    case 'workspace/codeLens/refresh':
      return null;
    case 'workspace/diagnostic/refresh':
      /* what it finds may differ now, as once it read the project: the open files are asked again */
      pullOpen(session);
      return null;
    case 'workspace/applyEdit':
      /* a file is changed only as the answer to a person's or the agent's act (FR-033) */
      return { applied: false, failureReason: 'Plicea applies no edit a language service asks for by itself.' };
    case 'window/showMessageRequest':
      return null;
    default:
      return undefined;
  }
}

/* what a session speaks to once it started: a program, or the part of Plicea that answers as one */
interface Spoken {
  write: (frame: Uint8Array) => void;
  stop: () => void;
  pid?: number;
}

/* starts the program of a language; nothing where the session is left as what says why it did not */
async function programStarted(
  session: Session,
  program: NonNullable<LanguageSaid['program']>,
  read: (chunk: Uint8Array) => void,
  exit: (code: number) => boolean,
): Promise<Spoken | undefined> {
  const { offered } = session.host;
  if (!offered.processes || offered.online) {
    session.state = 'not-installed';
    session.why = `The ${session.said.name} language service is a program, and this Plicea runs no programs for its tools.`;
    return undefined;
  }
  if (program.runsCode && !(await session.trusted())) {
    session.state = 'untrusted';
    session.why = `The ${session.said.name} language service can run code of this project, so it starts only once you trust the project.`;
    return undefined;
  }
  let found: Awaited<ReturnType<typeof program.find>>;
  try {
    found = await program.find(session.host);
  } catch (error) {
    session.state = 'not-installed';
    session.why = error instanceof Error ? error.message : String(error);
    return undefined;
  }
  session.state = 'starting';
  session.why = undefined;
  session.ending = false;
  session.heard = [];
  tellState(session);
  const io = session.host.io(program.tool);
  /* the code it ended with, where it ended before it was spoken to */
  let gone: number | undefined;
  const process = await io.start(
    found.command,
    program.arguments,
    {
      root: session.root,
      cwd: session.root,
      path: found.path,
      input: true,
      ...(program.env || found.env ? { env: { ...program.env, ...found.env } } : {}),
    },
    {
      out: (line, err) => {
        if (err && line.trim()) {
          session.heard = [...session.heard, line.trim()].slice(-MOST_HEARD);
        }
      },
      bytes: read,
      exit: code => {
        if (!exit(code)) {
          gone = code;
        }
      },
    },
  );
  if (gone !== undefined) {
    throw new Error(`it ended as it started (exit code ${gone})`);
  }
  return { write: frame => process.write?.(frame), stop: process.stop, pid: process.pid };
}

/* the part of Plicea that answers for a language as a program would: it is handed the frames a session writes, and
   what it writes is read as a program's */
function builtInStarted(session: Session, builtIn: LanguageBuiltIn, read: (chunk: Uint8Array) => void): Spoken {
  const { worker } = session.host;
  if (!worker) {
    throw new Error('this Plicea gives its tools no workers');
  }
  session.state = 'starting';
  session.why = undefined;
  session.ending = false;
  session.heard = [];
  tellState(session);
  const reader = new DapReader();
  const service = builtInService({
    builtIn,
    worker,
    host: () => session.host,
    addressOf: uri => addressOf(session, uri),
    write: message => {
      read(dapFrame({ jsonrpc: '2.0', ...message }));
    },
  });
  return {
    write: frame => {
      for (const message of reader.push(frame) as BuiltInMessage[]) {
        service.heard(message);
      }
    },
    stop: service.end,
  };
}

async function started(session: Session): Promise<void> {
  const { program, builtIn } = session.said;
  if ((await session.host.setting('on')) === false) {
    session.state = 'off';
    session.why = `The ${session.said.name} language service is switched off in its settings.`;
    return;
  }
  let client: LspClient | undefined;
  const read = (chunk: Uint8Array): void => client?.read(chunk);
  let spoken: Spoken | undefined;
  if (builtIn) {
    spoken = builtInStarted(session, builtIn, read);
  } else if (program) {
    spoken = await programStarted(session, program, read, code => {
      if (client) {
        exited(session, client, code);
      }
      return !!client;
    });
  } else {
    throw new Error(`${session.said.name} has no language service to start.`);
  }
  if (!spoken) {
    return;
  }
  const { write } = spoken;
  client = new LspClient(write, {
    told: (method, params) => {
      if (session.client !== client) {
        return;
      }
      if (method === 'textDocument/publishDiagnostics') {
        const { uri, diagnostics } = params as { uri: string; diagnostics?: Diagnostic[] };
        marked(session, uri, diagnostics ?? []);
      } else if (method === session.until) {
        projectRead(session);
      }
    },
    asked: (method, params) => asked(session, method, params),
  });
  session.client = client;
  session.stop = spoken.stop;
  session.pid = spoken.pid;
  const initialized = await client.ask<{
    capabilities?: Record<string, unknown>;
    serverInfo?: { version?: string };
  }>(
    'initialize',
    {
      processId: null,
      clientInfo: { name: 'Plicea' },
      rootUri: uriOf(session.root),
      workspaceFolders: [{ uri: uriOf(session.root), name: session.root.split(/[\\/]/).pop() ?? '' }],
      capabilities: CAPABILITIES,
      ...(program?.options ? { initializationOptions: program.options(session.root) } : {}),
    },
    { timeoutMs: START_MS },
  );
  if (session.client !== client) {
    return;
  }
  const capabilities = initialized.capabilities ?? {};
  session.offers = offersOf(capabilities);
  session.pulls = !!capabilities.diagnosticProvider;
  const sync = capabilities.textDocumentSync as number | { change?: number } | undefined;
  session.pieces = (typeof sync === 'object' ? sync.change : sync) === INCREMENTAL;
  session.version = initialized.serverInfo?.version;
  client.tell('initialized', {});
  const running = client;
  const { root } = session;
  const waits = await program?.ready?.({
    tell: (method, params) => running.tell(method, params),
    root,
    list: folder => session.host.io(program.tool).files.list(folder ? `${root}/${folder}` : root),
    uri: file => uriOf(`${root}/${file}`),
  });
  if (session.client !== client) {
    return;
  }
  session.ununtil?.();
  session.until = waits?.until;
  if (session.until) {
    /* a program that never says it read the project is asked all the same, after a while */
    session.ununtil = clock.later(() => {
      if (session.client === client) {
        projectRead(session);
      }
    }, READ_MS);
  }
  session.state = 'running';
  for (const [file, open] of session.open) {
    open.told = 0;
    open.toldText = undefined;
    tellOpen(session, file);
  }
  touch(session);
  tellState(session);
}

/* the program ended: by itself, which is a failure that is put right by starting it again a few times, or as asked */
function exited(session: Session, client: LspClient, code: number): void {
  client.ended();
  if (session.client !== client) {
    return;
  }
  session.client = undefined;
  session.stop = undefined;
  session.pid = undefined;
  session.unidle?.();
  if (session.ending) {
    return;
  }
  const now = clock.now();
  session.restarts = [...session.restarts.filter(at => now - at < RESTART_WINDOW_MS), now];
  if (session.restarts.length <= MOST_RESTARTS && sessions.get(session.key) === session) {
    session.state = 'starting';
    start(session).catch(() => undefined);
    return;
  }
  session.state = 'stopped';
  const cause = causeOf(session.heard);
  session.why = `The ${session.said.name} language service ended by itself ${session.restarts.length} times in a row (exit code ${code})${
    cause ? `: ${cause}` : '.'
  }`;
  unmarked(session);
  /* why it stopped is a problem of the project: a person who waits for its findings would see nothing happen */
  session.host.found?.(session.said.name, { '': [{ severity: 'warning', message: session.why, line: 0, column: 0 }] });
  tellState(session);
}

function start(session: Session): Promise<void> {
  session.starting ??= started(session)
    .catch((error: unknown) => {
      /* it did not come up: what it is left as says why */
      const client = session.client;
      session.ending = true;
      session.stop?.();
      client?.ended();
      session.client = undefined;
      session.state = 'stopped';
      session.why = `The ${session.said.name} language service could not be started: ${
        error instanceof Unanswered
          ? 'it did not answer'
          : (error instanceof Error ? error.message : String(error)).replace(/\.$/, '')
      }${causeOf(session.heard) ? ` (${causeOf(session.heard)})` : ''}.`;
      tellState(session);
    })
    .finally(() => {
      session.starting = undefined;
    });
  return session.starting;
}

/* ends its program, leaving the session as what it is from then on */
function end(session: Session, as: LanguageState, why?: string): void {
  session.unidle?.();
  const { client, stop } = session;
  session.ending = true;
  session.client = undefined;
  session.stop = undefined;
  session.pid = undefined;
  session.state = as;
  session.why = why;
  session.sources.clear();
  session.pulled.clear();
  session.ununtil?.();
  session.until = session.ununtil = undefined;
  if (client) {
    client
      .ask('shutdown', undefined, { timeoutMs: END_MS })
      .catch(() => undefined)
      .then(() => {
        client.tell('exit');
        client.ended();
      })
      .catch(() => undefined);
    clock.later(() => stop?.(), END_MS);
  } else {
    stop?.();
  }
  if (as !== 'resting') {
    unmarked(session);
  }
  tellState(session);
}

/* ---- the text of the files -------------------------------------------------------------------------------------- */

function tellOpen(session: Session, file: string): void {
  const open = session.open.get(file);
  const uri = uriIn(session, file);
  const client = session.client;
  if (!open || !uri || !client || session.state !== 'running') {
    return;
  }
  if (!open.told) {
    open.told = 1;
    client.tell('textDocument/didOpen', {
      textDocument: { uri, languageId: session.said.id(file), version: open.told, text: open.text },
    });
  } else {
    open.told++;
    /* a language service that takes pieces is told the piece that changed: the whole text with no place is what the
       protocol allows too, and what the Roslyn language server ends itself on */
    const piece = session.pieces && open.toldText !== undefined ? changedPiece(open.toldText, open.text) : undefined;
    client.tell('textDocument/didChange', {
      textDocument: { uri, version: open.told },
      contentChanges: [piece ?? { text: open.text }],
    });
  }
  const changed = open.toldText !== undefined;
  open.toldText = open.text;
  if (session.pulls) {
    pull(session, file, uri, client, open.told);
    if (changed) {
      pullOthers(session, file);
    }
  }
}

/* how long after the last change of a file the other open files are asked again, in milliseconds: typing asks once */
const OTHERS_AFTER = 300;

/* A change of one file changes what is found in the files that use it, and a language service that tells nothing by
   itself says so of no file it is not asked of: the other open files are asked again, once typing rests. */
function pullOthers(session: Session, changed: string): void {
  clearTimeout(session.others);
  const wait = setTimeout(() => {
    session.others = undefined;
    const client = session.client;
    if (!client || !session.pulls || session.state !== 'running') {
      return;
    }
    for (const [file, open] of session.open) {
      const uri = uriIn(session, file);
      if (file !== changed && uri && open.told) {
        pull(session, file, uri, client, open.told);
      }
    }
  }, OTHERS_AFTER);
  (wait as { unref?: () => void }).unref?.();
  session.others = wait;
}

/* where an offset of a text is, as the protocol counts it: a line ends at \r\n, \n or \r */
function positionAt(text: string, offset: number): Position {
  let [line, start] = [0, 0];
  for (const end of text.slice(0, offset).matchAll(/\r\n|\r|\n/g)) {
    line++;
    start = end.index + end[0].length;
  }
  return { line, character: offset - start };
}
/** The one piece of a text that became another, as the protocol tells a change: the place of what was there, and what
    stands there now. The piece never begins or ends within a pair of code units that are one letter, or between the
    two of a line's end. */
export function changedPiece(was: string, now: string): { range: Range; text: string } {
  const within = (text: string, at: number): boolean => {
    const [before, after] = [text.charCodeAt(at - 1), text.charCodeAt(at)];
    return (
      at > 0 &&
      at < text.length &&
      ((before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff) || (before === 13 && after === 10))
    );
  };
  const most = Math.min(was.length, now.length);
  let from = 0;
  while (from < most && was.charCodeAt(from) === now.charCodeAt(from)) {
    from++;
  }
  while (from > 0 && (within(was, from) || within(now, from) || was.charCodeAt(from - 1) === 13)) {
    from--;
  }
  let kept = 0;
  while (kept < most - from && was.charCodeAt(was.length - 1 - kept) === now.charCodeAt(now.length - 1 - kept)) {
    kept++;
  }
  while (kept > 0 && (within(was, was.length - kept) || within(now, now.length - kept))) {
    kept--;
  }
  return {
    range: { start: positionAt(was, from), end: positionAt(was, was.length - kept) },
    text: now.slice(from, now.length - kept),
  };
}

/* asks again what is found in every file that is open, of a language service that tells nothing by itself */
function pullOpen(session: Session): void {
  const client = session.client;
  if (!client || !session.pulls || session.state !== 'running') {
    return;
  }
  for (const [file, open] of session.open) {
    const uri = uriIn(session, file);
    if (uri && open.told) {
      pull(session, file, uri, client, open.told);
    }
  }
}

/* asks a language service that tells nothing by itself what it finds in a file: once, or once for each name it asked
   to be asked for */
function pull(session: Session, file: string, uri: string, client: LspClient, told: number): void {
  if (session.until) {
    return;
  }
  const sources = session.sources.size ? [...new Set(session.sources.values())] : [''];
  const answered = session.pulled.get(file) ?? new Map<string, readonly Diagnostic[]>();
  session.pulled.set(file, answered);
  for (const known of answered.keys()) {
    if (!sources.includes(known)) {
      answered.delete(known);
    }
  }
  for (const source of sources) {
    client
      .ask<{ kind?: string; items?: Diagnostic[] }>(
        'textDocument/diagnostic',
        { textDocument: { uri }, ...(source ? { identifier: source } : {}) },
        { timeoutMs: 30_000 },
      )
      .then(report => {
        if (session.client !== client || session.open.get(file)?.told !== told || report.kind === 'unchanged') {
          return;
        }
        answered.set(source, report.items ?? []);
        marked(session, uri, [...answered.values()].flat());
      })
      .catch(() => undefined);
  }
}

/* ---- what the calls ask ----------------------------------------------------------------------------------------- */

/** What a call needs of its host to reach the session of its language in the project. */
export type LanguageHost = Pick<
  ToolServiceHost,
  | 'project'
  | 'where'
  | 'push'
  | 'found'
  | 'forgets'
  | 'follows'
  | 'io'
  | 'setting'
  | 'offered'
  | 'worker'
  | 'settingsSchemas'
  | 'text'
  | 'names'
  | 'trust'
>;

/** How a session learns whether the person who asks trusts the project: by what they answered (ToolServiceHost.trust),
    and not where they were not asked, or where the host has no trust to ask, as one a test made by hand. */
const answeredOf = async (host: LanguageHost): Promise<boolean> => (await host.trust?.answered()) === true;
let trustOf: (host: LanguageHost) => Promise<boolean> = answeredOf;
/** Has the sessions learn it as they do by themselves again, after a test had them learn it another way. */
export const trustAsAnswered = (): void => void (trustOf = answeredOf);
export const trustBy = (asks: typeof trustOf): void => void (trustOf = asks);

/** The session of a language in the project of a call, made where there is none; it is not started by being asked for. */
function sessionOf(said: LanguageSaid, host: LanguageHost): Session {
  const root = host.where?.root ?? '';
  const at = host.where?.at ?? '';
  const key = keyOf(host.project, said.name, at);
  let session = sessions.get(key);
  if (!session) {
    session = {
      key,
      said,
      project: host.project,
      root,
      at,
      host,
      state: 'resting',
      offers: [],
      pulls: false,
      sources: new Map(),
      pulled: new Map(),
      open: new Map(),
      marks: new Map(),
      raw: new Map(),
      pieces: false,
      looks: new Map(),
      restarts: [],
      ending: false,
      heard: [],
      idleMs: IDLE_MS,
      trusted: () => trustOf(host),
    };
    sessions.set(key, session);
    const made = session;
    made.unfollow = host.follows?.(
      paths => {
        changedOnDisk(made, paths);
      },
      () => {
        /* its project closed */
        if (sessions.get(key) === made) {
          sessions.delete(key);
          end(made, 'resting');
        }
      },
    );
  }
  /* the newest call's host is the one that is asked from then on: its settings are the person's who asks now */
  session.host = host;
  return session;
}

/* files of the project changed on disk: a running language service is told, and one that rests wakes where it said
   something of one of them, which may no longer hold */
function changedOnDisk(session: Session, paths: readonly string[]): void {
  const served = paths.filter(path => {
    const name = path.toLowerCase();
    return (
      (!session.at || path.startsWith(`${session.at}/`)) && session.said.endings.some(ending => name.endsWith(ending))
    );
  });
  if (!served.length) {
    return;
  }
  if (session.state === 'running' && session.client) {
    session.client.tell('workspace/didChangeWatchedFiles', {
      changes: served.flatMap(path => {
        const uri = uriIn(session, path);
        return uri ? [{ uri, type: 2 }] : [];
      }),
    });
  } else if (session.state === 'resting' && served.some(path => session.marks.has(path))) {
    start(session).catch(() => undefined);
  }
}

/* has the session run, where it may: started where it rests, waited for where it starts */
async function running(session: Session): Promise<boolean> {
  const idle = Number(await session.host.setting('idle'));
  session.idleMs = Number.isFinite(idle) && idle >= 1 ? idle * 60_000 : IDLE_MS;
  if (
    session.state === 'resting' ||
    session.state === 'not-installed' ||
    session.state === 'off' ||
    session.state === 'untrusted'
  ) {
    await start(session);
  } else if (session.starting) {
    await session.starting;
  }
  if (session.state === 'running') {
    touch(session);
    return true;
  }
  return false;
}

/* what the person who asks answered about trusting the project */
async function trustSaid(host: LanguageHost): Promise<LanguageTrust> {
  const answered = await host.trust?.answered();
  return answered === undefined ? 'unasked' : answered ? 'trusted' : 'refused';
}

/** Keeps what a person answered about trusting the project, and brings the language in step with it: its service
    starts where it waited for the answer and has files open, and ends where the trust was taken back. Only a call a
    page of the person makes can answer (ToolServiceHost.trust). */
export async function languageTrust(said: LanguageSaid, host: LanguageHost, trusted: boolean): Promise<void> {
  const answer = host.trust?.answer;
  if (!answer) {
    throw new Error(
      'Only the person whose computer this is answers whether a project is trusted, on a page of Plicea.',
    );
  }
  await answer(trusted);
  const session = sessionOf(said, host);
  const was = session.state;
  await settled(session);
  if (session.state !== was) {
    tellState(session);
  }
}

/** The state of a language's service in the project, without starting it. */
export async function languageState(said: LanguageSaid, host: LanguageHost): Promise<LanguageStateOf> {
  const session = sessionOf(said, host);
  await settled(session);
  let memory: number | undefined;
  if (session.pid !== undefined && session.state === 'running') {
    memory = await memoryOf(session.pid, host).catch(() => undefined);
  }
  return {
    name: said.name,
    state: session.state,
    ...(session.why ? { why: session.why } : {}),
    ...(session.version ? { version: session.version } : {}),
    ...(memory ? { memory } : {}),
    offers: session.state === 'running' ? session.offers : [],
    ...(said.program?.runsCode ? { trust: await trustSaid(host) } : {}),
  };
}

/* Brings a session in step with the settings of its tool, which may have changed since it was started or refused: one
   that is switched off or whose program is gone is ended, and one that was off or had no program is started again where
   it has files open. A
   page asks how a language is when its settings were kept, so the status bar follows them. */
async function settled(session: Session): Promise<void> {
  const was = session.state;
  const { program } = session.said;
  if (
    program?.runsCode &&
    was !== 'untrusted' &&
    was !== 'off' &&
    was !== 'not-installed' &&
    !(await session.trusted())
  ) {
    /* the trust was taken back: its program ends, and what it found leaves */
    end(
      session,
      'untrusted',
      `The ${session.said.name} language service can run code of this project, so it starts only once you trust the project.`,
    );
    unmarked(session);
    return;
  }
  if (was === 'off' || was === 'not-installed' || (was === 'untrusted' && (await session.trusted()))) {
    if (session.open.size) {
      await start(session);
      if (session.state !== was && session.state !== 'starting' && session.state !== 'running') {
        tellState(session);
      }
    }
  } else if (was !== 'untrusted' && (await session.host.setting('on')) === false) {
    end(session, 'off', `The ${session.said.name} language service is switched off in its settings.`);
  } else if (was === 'running' || was === 'resting' || was === 'stopped') {
    /* its program was taken away, as with Remove in its settings: it is ended and says why */
    const gone = await session.said.program?.find(session.host).then(
      () => undefined,
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    if (gone !== undefined && session.state === was) {
      end(session, 'not-installed', gone);
    }
  }
}

/* the tool that asks the system how much memory a program uses: the IDE's own part, which declares the commands */
const self = { named: { label: 'Languages' }, io };
async function memoryOf(pid: number, host: LanguageHost): Promise<number | undefined> {
  const { where } = host;
  if (!where) {
    return undefined;
  }
  const io = host.io(self);
  const within = { root: where.root, timeoutMs: 3000 };
  if (isWindows(where.root)) {
    const ran = await io.run('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], within);
    const kilobytes = /"([\d.,\s]+) K"/.exec(ran.out)?.[1]?.replace(/\D/g, '');
    return kilobytes ? Number(kilobytes) * 1024 : undefined;
  }
  const ran = await io.run('ps', ['-o', 'rss=', '-p', String(pid)], within);
  const kilobytes = Number(ran.out.trim());
  return Number.isFinite(kilobytes) && kilobytes > 0 ? kilobytes * 1024 : undefined;
}

/** A file shows on a page, or its text was typed in: the language service is told, and started where it rests. */
export async function languageText(
  said: LanguageSaid,
  host: LanguageHost,
  file: string,
  text: string,
  version: number,
): Promise<void> {
  const session = sessionOf(said, host);
  /* an address that is none of the project is refused before anything is kept of it */
  uriIn(session, file);
  const was = session.open.get(file);
  session.open.delete(file);
  session.pulled.delete(file);
  session.open.set(file, {
    version,
    text,
    told: was?.told ?? 0,
    ...(was?.toldText === undefined ? {} : { toldText: was.toldText }),
  });
  for (const oldest of [...session.open.keys()].slice(0, Math.max(0, session.open.size - MOST_OPEN))) {
    languageClosed(said, host, oldest);
  }
  if ((await running(session)) && session.open.get(file)?.version === version && (was?.text !== text || !was.told)) {
    tellOpen(session, file);
  }
}

/** A file no longer shows: the language service is told, where it runs. */
export function languageClosed(said: LanguageSaid, host: LanguageHost, file: string): void {
  const session = sessionOf(said, host);
  const open = session.open.get(file);
  session.open.delete(file);
  session.pulled.delete(file);
  const uri = uriIn(session, file);
  if (open?.told && uri && session.state === 'running') {
    session.client?.tell('textDocument/didClose', { textDocument: { uri } });
  }
}

/* how long a language service is waited for to say what it found in a file it was shown for one question */
const LOOK_MS = 10_000;

/* Has a running language service know a file of its language that no page shows, for one question (the agent's, which
   asks about files nobody has open): it is told the text as it is on disk, the question is asked, and the file is
   told as closed again. With `found`, the question waits until the service said what it found in the file, or for a
   while. A file a page shows, and one that cannot be read, is asked about as it is. */
async function shown<R>(
  session: Session,
  host: LanguageHost,
  file: string,
  found: boolean,
  ask: () => R | Promise<R>,
): Promise<R> {
  const name = file.toLowerCase();
  if (session.open.has(file) || !session.said.endings.some(ending => name.endsWith(ending))) {
    return ask();
  }
  const text = await languageFile(session.said, host, file);
  if (text === undefined || session.open.has(file) || session.state !== 'running') {
    return ask();
  }
  const mine = { version: 0, text, told: 0 };
  session.open.set(file, mine);
  try {
    let heard: (() => void) | undefined;
    const told = new Promise<void>(done => {
      heard = done;
    });
    if (found) {
      session.looks.set(file, () => heard?.());
    }
    tellOpen(session, file);
    if (found) {
      await Promise.race([told, new Promise<void>(done => clock.later(done, LOOK_MS))]);
    }
    return await ask();
  } finally {
    session.looks.delete(file);
    /* a page that began to show it meanwhile keeps it open */
    if (session.open.get(file) === mine) {
      languageClosed(session.said, host, file);
    }
  }
}

/** What a session answers an ask of the protocol about a place in a file; undefined where it does not run, does not
    offer it, the text it knows is another than the one asked about, or it does not answer in time. */
export async function languageAsk(
  said: LanguageSaid,
  host: LanguageHost,
  offer: LanguageOffer,
  method: string,
  place: { readonly file: string; readonly line: number; readonly column: number; readonly version?: number },
  more: Readonly<Record<string, unknown>> = {},
  timeoutMs?: number,
): Promise<{ readonly answer: unknown; readonly address: (uri: string) => string | undefined } | undefined> {
  const session = sessionOf(said, host);
  if (!(await running(session)) || !session.offers.includes(offer)) {
    return undefined;
  }
  const open = session.open.get(place.file);
  if (place.version !== undefined && open && open.version !== place.version) {
    return undefined;
  }
  const uri = uriIn(session, place.file);
  const client = session.client;
  if (!uri || !client) {
    return undefined;
  }
  try {
    const answer = await shown(session, host, place.file, false, () =>
      client.ask(
        method,
        {
          textDocument: { uri },
          position: { line: place.line - 1, character: place.column - 1 },
          ...more,
        },
        timeoutMs === undefined ? {} : { timeoutMs },
      ),
    );
    return { answer, address: one => addressOf(session, one) };
  } catch (error) {
    if (error instanceof Unanswered) {
      return undefined;
    }
    throw error;
  }
}

/** The ways a running language service offers at a place of a file, as it answers them (the protocol's code actions),
    with the way to ask it more of one of them; undefined where it does not run, offers none, or knows another text
    than the one asked about. It is handed back what it found at the place, as it said it. */
export async function languageWays(
  said: LanguageSaid,
  host: LanguageHost,
  place: { readonly file: string; readonly line: number; readonly column: number; readonly version?: number },
): Promise<
  | {
      readonly ways: readonly unknown[];
      readonly address: (uri: string) => string | undefined;
      readonly ask: (method: string, params: unknown) => Promise<unknown>;
    }
  | undefined
> {
  const session = sessionOf(said, host);
  const at = { line: place.line - 1, character: place.column - 1 };
  const before = (one: Position, other: Position): boolean =>
    one.line < other.line || (one.line === other.line && one.character <= other.character);
  const asked = await languageAsk(
    said,
    host,
    'fix',
    'textDocument/codeAction',
    place,
    {
      range: { start: at, end: at },
      context: {
        diagnostics: (session.raw.get(place.file) ?? []).filter(
          one => before(one.range.start, at) && before(at, one.range.end),
        ),
        triggerKind: 1,
      },
    },
    FIX_MS,
  );
  const client = session.client;
  if (!asked || !client) {
    return undefined;
  }
  return {
    ways: Array.isArray(asked.answer) ? (asked.answer as readonly unknown[]) : [],
    address: asked.address,
    ask: (method, params) => client.ask(method, params, { timeoutMs: FIX_MS }),
  };
}
/* how long a language service is given to say its ways, or the change of one: a change of every file takes a while */
const FIX_MS = 30_000;

/** What a language service found, in a file or in every file under a folder; the session is started where it rests. */
export async function languageMarks(
  said: LanguageSaid,
  host: LanguageHost,
  path: string,
): Promise<{
  readonly state: LanguageStateOf;
  readonly marks: ReadonlyArray<LanguageMark & { readonly file: string }>;
}> {
  const session = sessionOf(said, host);
  const under = path.replace(/\/$/, '');
  const marksOf = () =>
    [...session.marks].flatMap(([file, of]) =>
      !under || file === under || file.startsWith(`${under}/`) ? of.map(mark => ({ ...mark, file })) : [],
    );
  /* a file no page shows is looked at for this question; a folder is answered by what was looked at before */
  const marks = (await running(session)) && under ? await shown(session, host, under, true, marksOf) : marksOf();
  return { state: await languageState(said, host), marks };
}

/** Starts the language service of the project again, as a person asks: what it found before goes with it. */
export async function languageRestart(said: LanguageSaid, host: LanguageHost): Promise<void> {
  const session = sessionOf(said, host);
  if (session.starting) {
    await session.starting;
  }
  if (session.client) {
    end(session, 'resting');
  }
  session.restarts = [];
  unmarked(session);
  session.state = 'resting';
  await start(session);
}

/** Ends every session of a language, as when its tool is switched off or goes: what they found leaves the Problems. */
export function languageDisposed(said: LanguageSaid): void {
  for (const [key, session] of [...sessions]) {
    if (session.said.name === said.name) {
      sessions.delete(key);
      session.unfollow?.();
      end(session, 'off');
    }
  }
}

/** The sessions there are, for a test. */
export const languageSessions = (): ReadonlyArray<{
  readonly key: string;
  readonly state: LanguageState;
  readonly pid?: number;
}> => [...sessions.values()].map(({ key, state, pid }) => ({ key, state, ...(pid === undefined ? {} : { pid }) }));

/** The text of a file of the project as the session knows it: what a page shows of it, else what is on disk;
    undefined where it cannot be read. */
export async function languageFile(said: LanguageSaid, host: LanguageHost, file: string): Promise<string | undefined> {
  const session = sessionOf(said, host);
  const open = session.open.get(file);
  if (open) {
    return open.text;
  }
  const path = pathOf({ root: session.root, at: session.at }, file);
  const tool = said.program?.tool ?? self;
  if (path === undefined) {
    return undefined;
  }
  return host
    .io(tool)
    .files.read(path)
    .then(
      bytes => (bytes.length > 2_000_000 ? undefined : new TextDecoder().decode(bytes)),
      () => undefined,
    );
}
