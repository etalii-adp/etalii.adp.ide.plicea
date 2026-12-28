/* The Language Server Protocol as ide-language speaks it (lsp.ts), against the language server of the tests started as
   a program: it is initialized, asked and answered, told and tells, an ask is ended before its answer and by its time,
   the program ends in the middle, and a message that comes in pieces is read whole. */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { dapFrame } from '../../../ide-debug/0.0.1/public';
import { LspClient, Unanswered } from '../sessions/lsp';

const SERVER = join(process.cwd(), 'src/tools/ide/ide-language/0.0.1/tests/server.mjs');
const URI = 'file:///project/a.tl';

interface Told {
  method: string;
  params: unknown;
}
let child: ChildProcess | undefined;
afterEach(() => {
  child?.kill();
  child = undefined;
});

function started(flags: readonly string[] = []): {
  client: LspClient;
  told: Told[];
  sent: Uint8Array[];
  gone: Promise<void>;
} {
  const told: Told[] = [];
  const sent: Uint8Array[] = [];
  const program = spawn(process.execPath, [SERVER, ...flags], { stdio: ['pipe', 'pipe', 'inherit'] });
  child = program;
  const client = new LspClient(
    frame => {
      sent.push(frame);
      program.stdin.write(frame);
    },
    {
      told: (method, params) => void told.push({ method, params }),
      asked: method => (method === 'workspace/configuration' ? [null] : undefined),
    },
  );
  program.stdout.on('data', (chunk: Buffer) => {
    client.read(chunk);
  });
  const gone = new Promise<void>(done => {
    program.on('exit', () => {
      client.ended();
      done();
    });
  });
  return { client, told, sent, gone };
}
const waitFor = async (holds: () => boolean): Promise<void> => {
  for (let tries = 0; !holds() && tries < 500; tries++) {
    await new Promise(done => setTimeout(done, 10));
  }
  assert.ok(holds(), 'what was waited for came');
};

test('a program is initialized, asked and answered, and tells what it finds', async () => {
  const { client, told } = started(['--version=2.3.4']);
  const initialized = await client.ask<{ serverInfo: { version: string }; capabilities: { hoverProvider: boolean } }>(
    'initialize',
    { processId: null, rootUri: 'file:///project', capabilities: {} },
  );
  assert.equal(initialized.serverInfo.version, '2.3.4');
  assert.equal(initialized.capabilities.hoverProvider, true);
  client.tell('initialized', {});
  client.tell('textDocument/didOpen', {
    textDocument: { uri: URI, languageId: 'testlanguage', version: 1, text: 'def alpha\nwrong alpha\n' },
  });
  await waitFor(() => told.length > 0);
  assert.equal(told[0]?.method, 'textDocument/publishDiagnostics');
  const { diagnostics } = told[0].params as {
    diagnostics: Array<{ message: string; range: { start: { line: number } } }>;
  };
  assert.deepEqual(
    diagnostics.map(one => [one.message, one.range.start.line]),
    [['This is wrong.', 1]],
  );
  const hover = await client.ask<{ contents: { value: string } }>('textDocument/hover', {
    textDocument: { uri: URI },
    position: { line: 0, character: 5 },
  });
  assert.equal(hover.contents.value, '**alpha** has 5 letters');
});

test('a request the program does not know is refused in its words, and the next is answered', async () => {
  const { client } = started();
  await client.ask('initialize', { capabilities: {} });
  await assert.rejects(client.ask('textDocument/unknown', {}), /not found/);
  assert.equal(await client.ask('shutdown'), null);
});

test('an ask that is ended before its answer is refused as cancelled, and the program is told', async () => {
  const { client, sent } = started(['--slow']);
  await client.ask('initialize', { capabilities: {} });
  const ending = new AbortController();
  const asked = client.ask(
    'textDocument/hover',
    { textDocument: { uri: URI }, position: { line: 0, character: 0 } },
    { signal: ending.signal },
  );
  ending.abort();
  await assert.rejects(asked, (error: unknown) => error instanceof Unanswered && error.why === 'cancelled');
  assert.match(new TextDecoder().decode(sent.at(-1)), /"\$\/cancelRequest"/);
});

test('an ask that waits longer than its time is refused, and the program is not ended for it', async () => {
  const { client } = started(['--slow']);
  await client.ask('initialize', { capabilities: {} });
  const before = Date.now();
  await assert.rejects(
    client.ask(
      'textDocument/hover',
      { textDocument: { uri: URI }, position: { line: 0, character: 0 } },
      { timeoutMs: 200 },
    ),
    (error: unknown) => error instanceof Unanswered && error.why === 'timeout',
  );
  assert.ok(Date.now() - before >= 190);
  assert.equal(await client.ask('shutdown'), null);
});

test('a program that ends in the middle leaves what was asked unanswered', async () => {
  const { client, gone } = started(['--slow', '--crash']);
  await client.ask('initialize', { capabilities: {} });
  client.tell('textDocument/didOpen', {
    textDocument: { uri: URI, languageId: 'testlanguage', version: 1, text: 'fine\n' },
  });
  const asked = client.ask('textDocument/hover', { textDocument: { uri: URI }, position: { line: 0, character: 0 } });
  client.tell('textDocument/didChange', {
    textDocument: { uri: URI, version: 2 },
    contentChanges: [{ text: 'crash\n' }],
  });
  await assert.rejects(asked, (error: unknown) => error instanceof Unanswered && error.why === 'ended');
  await gone;
  await assert.rejects(
    client.ask('shutdown'),
    (error: unknown) => error instanceof Unanswered && error.why === 'ended',
  );
});

test('a message that comes in pieces is read whole, and two in one piece are read both', () => {
  const told: Told[] = [];
  const answered: Uint8Array[] = [];
  const client = new LspClient(frame => void answered.push(frame), {
    told: (method, params) => void told.push({ method, params }),
    asked: method => (method === 'known' ? { fine: true } : undefined),
  });
  const first = dapFrame({ jsonrpc: '2.0', method: 'one', params: { text: 'héllo → wörld' } });
  const second = dapFrame({ jsonrpc: '2.0', method: 'two', params: 2 });
  const both = new Uint8Array([...first, ...second]);
  for (let at = 0; at < 7; at++) {
    client.read(both.subarray(at, at + 1));
  }
  client.read(both.subarray(7, first.length + 3));
  assert.deepEqual(told, [{ method: 'one', params: { text: 'héllo → wörld' } }]);
  client.read(both.subarray(first.length + 3));
  assert.deepEqual(
    told.map(one => one.method),
    ['one', 'two'],
  );
  /* what the program asks is answered, and what is not known is refused as the protocol says */
  client.read(dapFrame({ jsonrpc: '2.0', id: 7, method: 'known' }));
  client.read(dapFrame({ jsonrpc: '2.0', id: 'eight', method: 'unknown' }));
  const texts = answered.map(frame => new TextDecoder().decode(frame));
  assert.match(texts[0] ?? '', /"id":7,"result":\{"fine":true\}/);
  assert.match(texts[1] ?? '', /"id":"eight","error":\{"code":-32601/);
});
