/* The work of the SPARQL language beside the service (src/core/platform/service/tool-work.ts): the language server
   Qlue-ls, as its WebAssembly build, spoken to in the protocol it speaks. It is started when the first SPARQL file is
   asked about, and holds the files it was asked about. It is told of no endpoint, so it asks none: nothing
   here reaches a file, the network or a page. */
import { init_language_server, initSync, listen } from 'qlue-ls';
// @ts-expect-error -- a file imported as bytes: esbuild hands it over as a Uint8Array, which TypeScript has no type for
import wasm from 'qlue-ls/qlue_ls_bg.wasm' with { type: 'bytes' };
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { QueryAsked, QueryDoes, QueryPosition } from '../../../../libraries/library-language-query/0.0.1/public';

/* what the protocol calls each thing that is asked of a place */
const METHOD: Partial<Record<QueryDoes, string>> = {
  check: 'textDocument/diagnostic',
  describe: 'textDocument/hover',
  complete: 'textDocument/completion',
  uses: 'textDocument/references',
  rename: 'textDocument/rename',
};
const MOST_FINDINGS = 200;

interface Answered {
  readonly id?: number;
  readonly result?: unknown;
}
interface Server {
  ask: (method: string, params: object) => Promise<unknown>;
  tell: (method: string, params: object) => Promise<void>;
}

async function started(): Promise<Server> {
  /* it says what it does to the console, line by line, which is nothing to a person who types */
  for (const level of ['debug', 'info', 'log', 'warn', 'error'] as const) {
    console[level] = () => undefined;
  }
  initSync({ module: wasm as Uint8Array<ArrayBuffer> });
  const heard = new TransformStream<string, string>();
  const said = new TransformStream<string, string>();
  const server = init_language_server(said.writable.getWriter());
  void listen(server, heard.readable.getReader());
  const to = heard.writable.getWriter();
  const waiting = new Map<number, (result: unknown) => void>();
  const from = said.readable.getReader();
  const reads = async (): Promise<void> => {
    for (let one = await from.read(); !one.done; one = await from.read()) {
      const message = JSON.parse(one.value) as Answered;
      const asked = message.id === undefined ? undefined : waiting.get(message.id);
      if (message.id !== undefined && asked) {
        waiting.delete(message.id);
        /* it refuses what it has no answer to, as a hover where no endpoint is known: that is no answer, not a fault */
        asked(message.result ?? null);
      }
    }
  };
  void reads();
  let asks = 0;
  const tell = (method: string, params: object): Promise<void> =>
    to.write(JSON.stringify({ jsonrpc: '2.0', method, params }));
  const ask = async (method: string, params: object): Promise<unknown> => {
    const id = ++asks;
    const answered = new Promise<unknown>(done => {
      waiting.set(id, done);
    });
    await to.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
    return answered;
  };
  await ask('initialize', { processId: null, rootUri: null, capabilities: {} });
  await tell('initialized', {});
  return { ask, tell };
}

let server: Promise<Server> | undefined;
/* the files the server holds, by what the protocol calls them: it keeps what it read of a text by the name of its file,
   and closes none, so a file it knows is told as changed and never opened again */
const open = new Map<string, { readonly text: string; readonly version: number }>();
/* what is asked waits for what was asked before it, so that it is answered about the text it was asked with */
let last: Promise<unknown> = Promise.resolve();

async function hold({ tell }: Server, uri: string, text: string): Promise<void> {
  const known = open.get(uri);
  if (known?.text === text) {
    return;
  }
  const version = (known?.version ?? 0) + 1;
  open.set(uri, { text, version });
  if (!known) {
    await tell('textDocument/didOpen', { textDocument: { uri, languageId: 'sparql', version, text } });
    return;
  }
  const lines = known.text.split('\n');
  const end = { line: lines.length - 1, character: (lines.at(-1) ?? '').length };
  await tell('textDocument/didChange', {
    textDocument: { uri, version },
    contentChanges: [{ range: { start: { line: 0, character: 0 }, end }, text }],
  });
}

/** What of a way the server offers is read. */
interface Way {
  readonly label: string;
  readonly kind?: number;
  readonly detail?: string;
  readonly labelDetails?: { readonly detail?: string };
  readonly insertText?: string;
  readonly sortText?: string;
  readonly textEdit?: {
    readonly range: { readonly start: QueryPosition; readonly end: QueryPosition };
    readonly newText: string;
  };
  readonly additionalTextEdits?: readonly unknown[];
}
/* what a line holds before a place, and the part of the name there */
function wordAt(text: string, position: QueryPosition): { readonly before: string; readonly word: string } {
  const before = (text.split('\n')[position.line] ?? '').slice(0, position.character);
  return { before, word: /[?$]?(?<![\p{L}\p{N}_])[\p{L}\p{N}_]*$/u.exec(before)?.[0] ?? '' };
}
/* the kinds of the protocol's completion items */
const FUNCTION = 3;
const VARIABLE = 6;
/* the variables a query names, but for the one that is being typed */
function variablesOf(text: string, position: QueryPosition): Way[] {
  const lines = text.split('\n');
  const { word } = wordAt(text, position);
  const line = lines[position.line] ?? '';
  lines[position.line] = line.slice(0, position.character - word.length) + line.slice(position.character);
  const names = new Set(
    lines
      .map(one => one.replace(/(?:^|\s)#.*$/, ''))
      .join('\n')
      .match(/[?$][\p{L}_][\p{L}\p{N}_]*/gu),
  );
  return [...names].map(label => ({ label, kind: VARIABLE, detail: 'variable', sortText: '0' }));
}
/* The ways that fit what is typed at a place: the server answers some whatever is typed and leaves the choice to the
   editor. One that changes the text elsewhere too is left out, as the editor puts in one text at one place. */
function offered(
  answer: unknown,
  text: string,
  position: QueryPosition,
): Array<Way & { readonly textEdit: NonNullable<Way['textEdit']> }> {
  const { items } = (answer ?? { items: [] }) as { items: readonly Way[] };
  const { before, word } = wordAt(text, position);
  /* where a function may stand a variable of the query may too, which it does not say */
  const variables = items.some(one => one.kind === FUNCTION) ? variablesOf(text, position) : [];
  return [...variables, ...items.filter(one => !one.additionalTextEdits?.length)]
    .map(one => {
      const range = one.textEdit?.range ?? {
        start: { line: position.line, character: position.character - word.length },
        end: position,
      };
      const detail = one.detail ?? one.labelDetails?.detail?.trim();
      return {
        ...one,
        ...(detail ? { detail } : {}),
        textEdit: { range, newText: one.textEdit?.newText ?? one.insertText ?? one.label },
      };
    })
    .filter(({ label, textEdit: { range } }) =>
      label.toLowerCase().startsWith(before.slice(range.start.character).trimStart().toLowerCase()),
    );
}
/* what the protocol's request needs beside the file and the place; a variable is named without its question mark */
const more = (asked: QueryAsked): object => {
  switch (asked.do) {
    case 'complete':
      return { context: { triggerKind: 1 } };
    case 'uses':
      return { context: { includeDeclaration: true }, ...asked.more };
    case 'rename': {
      const name = asked.more?.newName;
      return { newName: typeof name === 'string' ? name.replace(/^[?$]/, '') : '' };
    }
    default:
      return {};
  }
};

/* A name that begins as a shorter one is read as that one and a rest (`strst` as `str` and `st`), where the server
   offers nothing: it is asked what may stand there at all, with the name taken out, and what begins so is offered. */
async function begun(running: Server, asked: QueryAsked, position: QueryPosition): Promise<object[]> {
  const { word } = wordAt(asked.text, position);
  if (!word) {
    return [];
  }
  const at = { line: position.line, character: position.character - word.length };
  const lines = asked.text.split('\n');
  const line = lines[position.line] ?? '';
  lines[position.line] = line.slice(0, at.character) + line.slice(position.character);
  const without = lines.join('\n');
  await hold(running, asked.uri, without);
  const answer = await running.ask('textDocument/completion', {
    textDocument: { uri: asked.uri },
    position: at,
    ...more(asked),
  });
  return offered(answer, without, at)
    .filter(one => one.label.toLowerCase().startsWith(word.toLowerCase()))
    .map(one => ({ ...one, textEdit: { range: { start: at, end: position }, newText: one.textEdit.newText } }));
}

async function run(asked: QueryAsked, method: string): Promise<unknown> {
  server ??= started();
  const running = await server;
  await hold(running, asked.uri, asked.text);
  const answer = await running.ask(method, {
    textDocument: { uri: asked.uri },
    ...(asked.position ? { position: asked.position } : {}),
    ...more(asked),
  });
  if (asked.do === 'check') {
    /* a text of comments alone is a query that is not written yet */
    const items = (answer as { items?: Array<{ message: string }> } | null)?.items ?? [];
    return asked.text.split('\n').some(line => !/^\s*(?:#|$)/.test(line))
      ? items.slice(0, MOST_FINDINGS).map(one => ({ ...one, message: one.message.trim() }))
      : [];
  }
  if (asked.do === 'complete' && asked.position) {
    const fits = offered(answer, asked.text, asked.position);
    return fits.length ? fits : begun(running, asked, asked.position);
  }
  return answer;
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<QueryAsked> | null;
    const method = asked?.do ? METHOD[asked.do] : undefined;
    if (typeof asked?.text !== 'string' || typeof asked.uri !== 'string' || !method) {
      throw new Error('The SPARQL language was asked something it does not answer.');
    }
    const answered = last.then(() => run(asked as QueryAsked, method));
    /* oxlint-disable-next-line plicea/no-silent-catch -- whoever asked is told of it; the worker imports nothing of Plicea */
    last = answered.catch(() => undefined);
    return answered;
  },
};
