/* Option A (etalii.adp spec 115, SC-001, SC-003): a question is sent to a model through each of the four APIs, with
   the whole conversation, to the address that was set and nowhere else, with the key as that API takes it; the answer
   is the model's words, and a failure is said in words that never hold the key. A small server stands in for each API. */
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { create } from '@bufbuild/protobuf';
import { AgentMessageSchema, Author, ConversationSchema } from '../../src/core/storage/gen/adp/storage/v1/agent_pb';
import { askModel, type ModelApi } from '../../src/core/service/workspace/agent/model';

interface Seen {
  path: string;
  headers: IncomingMessage['headers'];
  body: Record<string, unknown>;
}
const seen: Seen[] = [];
let reply: (seen: Seen) => { status: number; body: unknown; events?: unknown[] } = () => ({ status: 500, body: {} });
const server = createServer((request, response) => {
  let text = '';
  request.on('data', chunk => (text += chunk));
  request.on('end', () => {
    const one = {
      path: request.url ?? '',
      headers: request.headers,
      body: JSON.parse(text) as Record<string, unknown>,
    };
    seen.push(one);
    const { status, body, events } = reply(one);
    if (events) {
      /* server-sent events, one at a time, as a model streams its answer */
      response.writeHead(status, { 'content-type': 'text/event-stream' });
      let at = 0;
      const next = (): void => {
        if (at === events.length) return void response.end();
        const event = events[at++];
        response.write(`data: ${typeof event === 'string' ? event : JSON.stringify(event)}\n\n`);
        setTimeout(next, 5);
      };
      next();
      return;
    }
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  });
});
await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

const conversation = create(ConversationSchema, {
  messages: [
    create(AgentMessageSchema, { author: Author.USER, text: 'Hello' }),
    create(AgentMessageSchema, { author: Author.AGENT, text: 'Hi, what can I do?' }),
    create(AgentMessageSchema, { author: Author.USER, text: 'What is a context map?' }),
  ],
});
const KEY = 'sk-secret-123';

const answers: Record<ModelApi, { path: string; body: unknown; key: (seen: Seen) => string | undefined }> = {
  anthropic: {
    path: '/v1/messages',
    body: { content: [{ type: 'text', text: 'A map of bounded contexts.' }] },
    key: one => one.headers['x-api-key'] as string,
  },
  openai: {
    path: '/v1/chat/completions',
    body: { choices: [{ message: { content: 'A map of bounded contexts.' } }] },
    key: one => one.headers.authorization as string,
  },
  'openai-compatible': {
    path: '/v1/chat/completions',
    body: { choices: [{ message: { content: 'A map of bounded contexts.' } }] },
    key: one => one.headers.authorization as string,
  },
  gemini: {
    path: '/v1beta/models/m-1:streamGenerateContent?alt=sse',
    body: { candidates: [{ content: { parts: [{ text: 'A map of ' }, { text: 'bounded contexts.' }] } }] },
    key: one => one.headers['x-goog-api-key'] as string,
  },
};

for (const [api, expected] of Object.entries(answers) as [ModelApi, (typeof answers)[ModelApi]][])
  test(`${api}: the whole conversation goes to the address that was set, with the key, and the answer is the model's`, async () => {
    seen.length = 0;
    reply = () => ({ status: 200, body: expected.body });
    const answer = await askModel(
      { api, endpoint: base + '/', model: 'm-1', key: KEY },
      'You are Plicea.',
      conversation,
    );
    assert.equal(answer.text, 'A map of bounded contexts.');
    assert.equal(seen.length, 1);
    assert.equal(seen[0]!.path, expected.path);
    assert.match(expected.key(seen[0]!) ?? '', new RegExp(KEY));
    const sent = JSON.stringify(seen[0]!.body);
    for (const said of ['Hello', 'Hi, what can I do?', 'What is a context map?', 'You are Plicea.'])
      assert.ok(sent.includes(said), `${said} is not sent`);
    /* no tool is offered to the model (FR-017) */
    assert.doesNotMatch(sent, /"tools"|"functions"|functionDeclarations/);
  });

test('an address that already names the path of the API is taken as it is', async () => {
  seen.length = 0;
  reply = () => ({ status: 200, body: answers.openai.body });
  await askModel({ api: 'openai-compatible', endpoint: `${base}/v1`, model: 'm', key: '' }, 's', conversation);
  await askModel(
    { api: 'openai-compatible', endpoint: `${base}/v1/chat/completions`, model: 'm', key: '' },
    's',
    conversation,
  );
  assert.deepEqual(
    seen.map(one => one.path),
    ['/v1/chat/completions', '/v1/chat/completions'],
  );
  /* an OpenAI-compatible server is asked without a key where none is set */
  assert.equal(seen[0]!.headers.authorization, undefined);
});

test('a refusal of the server is said in its words, without the key', async () => {
  reply = () => ({ status: 401, body: { error: { message: `Invalid key ${KEY}` } } });
  const answer = await askModel({ api: 'openai', endpoint: base, model: 'm', key: KEY }, 's', conversation);
  assert.match(answer.text, /^OpenAI answered 401: Invalid key/);
  assert.ok(!answer.text.includes(KEY));
});

test('a server that does not answer in time, or cannot be reached, is said so', async () => {
  reply = () => ({ status: 200, body: answers.openai.body });
  const slow = createServer(() => {});
  await new Promise<void>(done => slow.listen(0, '127.0.0.1', done));
  const answer = await askModel(
    { api: 'openai', endpoint: `http://127.0.0.1:${(slow.address() as AddressInfo).port}`, model: 'm-1', key: KEY },
    's',
    conversation,
    () => {},
    200,
  );
  slow.closeAllConnections();
  slow.close();
  assert.equal(answer.text, 'm-1 did not answer within 1 second.');
  const gone = await askModel(
    { api: 'openai', endpoint: 'http://127.0.0.1:1', model: 'm', key: KEY },
    's',
    conversation,
  );
  assert.match(gone.text, /^127\.0\.0\.1:1 could not be reached/);
});

const streams: Record<ModelApi, { path: string; events: unknown[] }> = {
  anthropic: {
    path: '/v1/messages',
    events: [
      { type: 'message_start', message: {} },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'A map ' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'of **contexts**.' } },
      { type: 'message_stop' },
    ],
  },
  openai: {
    path: '/v1/chat/completions',
    events: [
      { choices: [{ delta: { role: 'assistant' } }] },
      { choices: [{ delta: { content: 'A map ' } }] },
      { choices: [{ delta: { content: 'of **contexts**.' } }] },
      '[DONE]',
    ],
  },
  'openai-compatible': {
    path: '/v1/chat/completions',
    events: [
      { choices: [{ delta: { content: 'A map ' } }] },
      { choices: [{ delta: { content: 'of **contexts**.' } }] },
      '[DONE]',
    ],
  },
  gemini: {
    path: '/v1beta/models/m-1:streamGenerateContent?alt=sse',
    events: [
      { candidates: [{ content: { parts: [{ text: 'A map ' }] } }] },
      { candidates: [{ content: { parts: [{ text: 'of **contexts**.' }] } }] },
    ],
  },
};

for (const [api, expected] of Object.entries(streams) as [ModelApi, (typeof streams)[ModelApi]][])
  test(`${api}: a streamed answer is told as it comes, and is whole at the end`, async () => {
    seen.length = 0;
    reply = () => ({ status: 200, body: {}, events: expected.events });
    const told: string[] = [];
    const answer = await askModel({ api, endpoint: base, model: 'm-1', key: KEY }, 's', conversation, text =>
      told.push(text),
    );
    assert.equal(seen[0]!.path, expected.path);
    assert.deepEqual(told, ['A map ', 'A map of **contexts**.']);
    assert.equal(answer.text, 'A map of **contexts**.');
  });

test('an error in the middle of a stream keeps what came, and says what went wrong', async () => {
  reply = () => ({
    status: 200,
    body: {},
    events: [
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Half' } },
      { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } },
    ],
  });
  const answer = await askModel({ api: 'anthropic', endpoint: base, model: 'm', key: KEY }, 's', conversation);
  assert.equal(answer.text, 'Half\n\n(Overloaded)');
});
