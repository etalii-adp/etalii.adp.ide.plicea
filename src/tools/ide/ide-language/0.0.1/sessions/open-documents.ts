/* Tells a language server which documents are open and what changed in them. */
import {
  type Diagnostic,
  MOST_RESTARTS,
  type Position,
  RESTART_WINDOW_MS,
  type Range,
  START_MS,
  type Session,
  addressOf,
  clock,
  marked,
  sessionAt,
  tellState,
  uriIn,
  uriOf,
} from './sessions';
import type { LanguageBuiltIn } from '../served';
import {
  CAPABILITIES,
  INCREMENTAL,
  READ_MS,
  type Spoken,
  asked,
  causeOf,
  offersOf,
  programStarted,
  projectRead,
  pull,
  touch,
  unmarked,
} from './program-session';
import { DapReader, dapFrame } from '../../../ide-debug/0.0.1/public';
import { type BuiltInMessage, builtInService } from './builtin';
import { LspClient, Unanswered } from './lsp';
import { ignored } from '../../../../../core/log';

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
    follows: session.follows,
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
    tell: (method, params) => {
      running.tell(method, params);
    },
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
  if (session.restarts.length <= MOST_RESTARTS && sessionAt(session.key) === session) {
    session.state = 'starting';
    start(session).catch(ignored('ide-language/open-documents'));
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

/* Starts the language server of a session. */
export function start(session: Session): Promise<void> {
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

/* ---- the text of the files -------------------------------------------------------------------------------------- */

/* Tells the language service of an open file: that it is open, the first time, and what changed of its text after. */
export function tellOpen(session: Session, file: string): void {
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
