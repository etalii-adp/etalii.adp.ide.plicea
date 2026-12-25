/* The work of the ADP tool language beside the service (src/core/platform/service/tool-work.ts): the language service
   of etalii.adp spec 035, as its WebAssembly build (server/, fetched by server/fetch.mjs), spoken to in the protocol it
   speaks. It is started when the first `.atd` file is asked about. Each ask names a file with its text and the files
   beside it: the server is told the text where it is another than it knows, and reads the parts, the imports and the
   traces of a description from what the ask handed over, as it would from a disk. Nothing here reaches a file, the
   network or a page. */
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import { nameIn, type AtdAsked } from '../asked';
// @ts-expect-error -- a file imported as bytes: esbuild hands it over as a Uint8Array, which TypeScript has no type for
import wasm from '../server/adp_atd_lsp_bg.wasm' with { type: 'bytes' };
import { start, WasmServer } from '../server/glue.js';

interface Message {
  readonly id?: number;
  readonly method?: string;
  readonly params?: { readonly uri?: string; readonly diagnostics?: unknown };
  readonly result?: unknown;
  readonly error?: { readonly message?: string };
}

/* the files beside the one that is asked about now, by their names: what the server reads */
let beside: Readonly<Record<string, string>> = {};
let server: WasmServer | undefined;
/* the one file the server holds open, by what the protocol calls it, with its text and the count it was told it by:
   the file that was asked about last. Another is closed first, since the server checks every file it holds open again
   at each change */
let open: { readonly uri: string; text: string; version: number } | undefined;
let asks = 0;

const said = (messages: string): Message[] => JSON.parse(messages) as Message[];
function send(to: WasmServer, message: object): Message[] {
  return said(to.handle(JSON.stringify({ jsonrpc: '2.0', ...message })));
}
const build = wasm as Uint8Array;

function started(): WasmServer {
  if (!server) {
    start(build);
    const made = WasmServer.withFiles(
      path => beside[nameIn(path)] ?? null,
      folder => {
        const under = folder.replace(/[\\/]$/, '');
        const between = under.includes('\\') && !under.includes('/') ? '\\' : '/';
        return Object.keys(beside)
          .filter(name => name.endsWith('.atd'))
          .map(name => `${under}${between}${name}`);
      },
    );
    send(made, { id: ++asks, method: 'initialize', params: { processId: null, rootUri: null, capabilities: {} } });
    send(made, { method: 'initialized', params: {} });
    server = made;
  }
  return server;
}

/* What is wrong in the files, of the messages the server wrote: the last it said of the one that was asked about. */
function foundIn(messages: readonly Message[], uri: string, before: unknown): unknown {
  let found = before;
  for (const { method, params } of messages) {
    if (method === 'textDocument/publishDiagnostics' && params?.uri === uri) {
      found = params.diagnostics;
    }
  }
  return found;
}

async function run(asked: AtdAsked): Promise<unknown> {
  const to = started();
  beside = asked.beside;
  /* the server is told the text, and says what is wrong in it and in what it is made of */
  let found: unknown;
  if (open && open.uri !== asked.uri) {
    send(to, { method: 'textDocument/didClose', params: { textDocument: { uri: open.uri } } });
    open = undefined;
  }
  if (!open) {
    open = { uri: asked.uri, text: asked.text, version: 1 };
    found = foundIn(
      send(to, {
        method: 'textDocument/didOpen',
        params: { textDocument: { uri: asked.uri, languageId: 'atd', version: 1, text: asked.text } },
      }),
      asked.uri,
      found,
    );
  } else if (open.text !== asked.text || asked.do === 'check') {
    /* told again for a check also where the text is the same: a file beside it may be another by now */
    open.text = asked.text;
    open.version++;
    found = foundIn(
      send(to, {
        method: 'textDocument/didChange',
        params: { textDocument: { uri: asked.uri, version: open.version }, contentChanges: [{ text: asked.text }] },
      }),
      asked.uri,
      found,
    );
  }
  if (to.pending()) {
    found = foundIn(said(to.flush()), asked.uri, found);
  }
  if (asked.do === 'check') {
    return Array.isArray(found) ? found : [];
  }
  const id = ++asks;
  const answer = send(to, {
    id,
    method: `textDocument/${asked.do}`,
    params: { textDocument: { uri: asked.uri }, position: asked.position, ...asked.more },
  }).find(one => one.id === id);
  if (answer?.error) {
    throw new Error(answer.error.message ?? 'The language service of the ADP tool language refused.');
  }
  return answer?.result ?? null;
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<AtdAsked> | null;
    if (typeof asked?.do !== 'string' || typeof asked.uri !== 'string' || typeof asked.text !== 'string') {
      throw new Error('The ADP tool language was asked something it does not answer.');
    }
    return run({ ...(asked as AtdAsked), beside: asked.beside ?? {} }).catch((error: unknown) => {
      /* a server that failed is not asked again: the next ask starts a new one */
      server = undefined;
      open = undefined;
      throw error;
    });
  },
};
