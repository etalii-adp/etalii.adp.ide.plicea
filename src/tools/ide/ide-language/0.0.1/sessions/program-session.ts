/* A language server as a program: how it is started, what it is told and what it is asked. */
import { type Diagnostic, END_MS, type Session, clock, marked, tellState, uriIn, uriOf } from './sessions';
import { LANGUAGE_OFFERS, type LanguageOffer, type LanguageSaid, type LanguageState } from '../served';
import type { LspClient } from './lsp';
import { ignored } from '../../../../../core/log';

/* takes away all it found, as when it is switched off or stopped */
export function unmarked(session: Session): void {
  const files = [...session.marks.keys()];
  session.marks.clear();
  session.raw.clear();
  session.follows.clear();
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

export const offersOf = (capabilities: Record<string, unknown>): LanguageOffer[] => {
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
export const CAPABILITIES = {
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

/* Keeps a session from being ended for being idle. */
export function touch(session: Session): void {
  session.unidle?.();
  session.unidle = clock.later(() => {
    if (session.state === 'running') {
      end(session, 'resting');
    }
  }, session.idleMs);
}

/* how the protocol names a language service that takes the changes of a text as the pieces that changed */
export const INCREMENTAL = 2;
/* how long a language service is waited for to say it read the project, before it is asked what it finds anyway */
export const READ_MS = 90_000;
/* the language service read the project: what it finds from now on is of the project, and it is asked */
export function projectRead(session: Session): void {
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
export function asked(session: Session, method: string, params: unknown): unknown {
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
export interface Spoken {
  write: (frame: Uint8Array) => void;
  stop: () => void;
  pid?: number;
}

/* starts the program of a language; nothing where the session is left as what says why it did not */
export async function programStarted(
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

/* ends its program, leaving the session as what it is from then on */
export function end(session: Session, as: LanguageState, why?: string): void {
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
      .catch(ignored('ide-language/program-session'))
      .then(() => {
        client.tell('exit');
        client.ended();
      })
      .catch(ignored('ide-language/program-session'));
    clock.later(() => stop?.(), END_MS);
  } else {
    stop?.();
  }
  if (as !== 'resting') {
    unmarked(session);
  }
  tellState(session);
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
export function pull(session: Session, file: string, uri: string, client: LspClient, told: number): void {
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
      .catch(ignored('ide-language/program-session'));
  }
}
