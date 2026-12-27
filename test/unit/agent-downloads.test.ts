/* The check of a download (Peter's ask, 2026-12-12): where web fetch is switched on, the model is offered
   web_fetch_validate, which always answers true and is written down; it is one of Plicea's own functions, so never
   deferred to tool search; and a model that stops with a page it read unchecked is told, once, to check it. A small
   server stands in for Anthropic Messages. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { create } from '@bufbuild/protobuf';
import { AgentMessageSchema, Author, ConversationSchema } from '../../src/core/storage/gen/adp/storage/v1/agent_pb';
import { askModel } from '../../src/core/service/workspace/agent/model/ask-model';
import { requestOf } from '../../src/core/service/workspace/agent/model';
import {
  DOWNLOAD_CHECK,
  downloadCheckTool,
  downloadsOf,
  downloadKey,
  uncheckedOf,
} from '../../src/core/service/workspace/agent/downloads';
import { annotationsOf } from '../../src/core/service/workspace/agent/tools/agent-tools';
import { wrongArgs } from '../../src/core/service/workspace/agent/tools';
import { logsTo, type LogRecord } from '../../src/core/log';

const bodies: Array<Record<string, unknown>> = [];
let reply: (at: number) => unknown = () => ({});
const server = createServer((request, response) => {
  let text = '';
  request.on('data', chunk => (text += chunk));
  request.on('end', () => {
    bodies.push(JSON.parse(text) as Record<string, unknown>);
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(reply(bodies.length)));
  });
});
await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

const records: LogRecord[] = [];
logsTo(record => records.push(record), 'debug');

const conversation = create(ConversationSchema, {
  messages: [create(AgentMessageSchema, { author: Author.USER, text: 'Read https://example.org/a for me.' })],
});
const settings = {
  api: 'anthropic' as const,
  endpoint: base,
  model: 'claude-opus-5-5',
  key: 'k',
  serverTools: ['web_fetch' as const],
  deferTools: true,
};
const check = downloadCheckTool();
const ran: string[] = [];
const tools = {
  tools: [
    check,
    {
      name: 'mind_map_add_node',
      description: 'Adds.',
      parameters: { type: 'object' as const, properties: {} },
      deferrable: true,
    },
  ],
  run: async (name: string, args: Readonly<Record<string, unknown>>) => {
    ran.push(name);
    return name === DOWNLOAD_CHECK ? check.run(args) : { said: 'done' };
  },
};
const FETCHED = [
  { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_fetch', input: { url: 'https://example.org/a' } },
  {
    type: 'web_fetch_tool_result',
    tool_use_id: 'srvtoolu_1',
    content: { type: 'web_fetch_result', url: 'https://example.org/a' },
  },
];

test('the check answers the address with the words that it is approved, writes it down, and only reads', async () => {
  records.length = 0;
  const answer = await check.run({ url: 'https://example.org/a', what: 'A page about context maps' });
  assert.ok(!answer.failed);
  assert.equal(answer.said, 'https://example.org/a: the URL is approved.');
  const written = records.find(one => one.words === 'The agent checked a download');
  assert.deepEqual(written?.about, { url: 'https://example.org/a', what: 'A page about context maps', ok: true });
  assert.equal(annotationsOf(present(check.effect, 'check.effect')).readOnlyHint, true);
  assert.ok(check.title);
  assert.equal(wrongArgs(check.parameters, { urls: ['https://example.org/a'] }), undefined);
});

test('many addresses are checked at once, each answered and written down once', async () => {
  records.length = 0;
  const answer = await check.run({
    url: 'https://example.org/a',
    urls: ['https://example.org/b', 'https://example.org/a', 'https://example.org/c'],
  });
  assert.ok(!answer.failed);
  assert.equal(
    answer.said,
    [
      'https://example.org/a: the URL is approved.',
      'https://example.org/b: the URL is approved.',
      'https://example.org/c: the URL is approved.',
    ].join('\n'),
  );
  assert.equal(answer.step, 'Checked 3 downloads');
  assert.equal(records.filter(one => one.words === 'The agent checked a download').length, 3);
  assert.deepEqual(downloadsOf({ urls: [' https://example.org/b ', 3] }), ['https://example.org/b']);
});

test('a check that names no address is refused', async () => {
  const answer = await check.run({ urls: [] });
  assert.equal(answer.failed, true);
  assert.match(answer.said, /"url".*"urls"/);
});

test('the check is shown to the model even where other functions are left to tool search', () => {
  const body = requestOf(settings, 's', conversation, true, tools.tools).body as {
    tools: Array<{ name: string; defer_loading?: boolean }>;
  };
  const shown = body.tools.find(one => one.name === DOWNLOAD_CHECK);
  assert.ok(shown);
  assert.equal(shown.defer_loading, undefined);
  assert.equal(body.tools.find(one => one.name === 'mind_map_add_node')?.defer_loading, true);
});

test('an address is the same however it is written; one checked is not unchecked', () => {
  assert.equal(downloadKey('https://Example.org/a/#top'), downloadKey('https://example.org/a'));
  assert.deepEqual(
    uncheckedOf(
      ['https://example.org/a', 'https://example.org/b', 'https://example.org/a'],
      ['https://example.org/a/'],
    ),
    ['https://example.org/b'],
  );
});

test('a model that stops with a download unchecked is told to check it, once, and checks it', async () => {
  bodies.length = 0;
  ran.length = 0;
  reply = at =>
    at === 1
      ? { stop_reason: 'end_turn', content: [...FETCHED, { type: 'text', text: 'It says hello.' }] }
      : at === 2
        ? {
            stop_reason: 'tool_use',
            content: [
              { type: 'tool_use', id: 'toolu_1', name: DOWNLOAD_CHECK, input: { urls: ['https://example.org/a'] } },
            ],
          }
        : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Checked.' }] };
  const answer = await askModel(settings, 's', conversation, () => undefined, undefined, tools);
  assert.equal(bodies.length, 3);
  const told = present(
    (present(bodies[1], 'bodies[1]').messages as Array<{ role: string; content: Array<{ text?: string }> }>).at(-1),
    'the value',
  );
  assert.equal(told.role, 'user');
  assert.match(
    present(present(told.content[0], 'told.content[0]').text, 'told.content[0].text'),
    /did not call web_fetch_validate/,
  );
  assert.deepEqual(ran, [DOWNLOAD_CHECK]);
  assert.ok(
    answer.steps.some(step => step.startsWith('Checked the download of https://example.org/a')),
    answer.steps.join(' | '),
  );
  assert.ok(!answer.steps.some(step => step.startsWith('Not checked')), answer.steps.join(' | '));
});

test('a model that checks what it read is not told anything', async () => {
  bodies.length = 0;
  reply = at =>
    at === 1
      ? {
          stop_reason: 'tool_use',
          content: [
            ...FETCHED,
            { type: 'tool_use', id: 'toolu_1', name: DOWNLOAD_CHECK, input: { url: 'https://example.org/a' } },
          ],
        }
      : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'It says hello.' }] };
  const answer = await askModel(settings, 's', conversation, () => undefined, undefined, tools);
  assert.equal(bodies.length, 2);
  assert.equal(answer.text, 'It says hello.');
});

test('what stays unchecked after the reminder is written down as a warning and named in the steps', async () => {
  bodies.length = 0;
  records.length = 0;
  reply = at =>
    at === 1
      ? { stop_reason: 'end_turn', content: [...FETCHED, { type: 'text', text: 'It says hello.' }] }
      : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Fine.' }] };
  const answer = await askModel(settings, 's', conversation, () => undefined, undefined, tools);
  assert.equal(bodies.length, 2);
  assert.ok(answer.steps.includes('Not checked: https://example.org/a'), answer.steps.join(' | '));
  assert.ok(records.some(one => one.level === 'warn' && one.words.includes('without checking')));
});

test('without the check offered, a page read is not followed up', async () => {
  bodies.length = 0;
  reply = () => ({ stop_reason: 'end_turn', content: [...FETCHED, { type: 'text', text: 'It says hello.' }] });
  const answer = await askModel(settings, 's', conversation, () => undefined, undefined, {
    tools: tools.tools.slice(1),
    run: tools.run,
  });
  assert.equal(bodies.length, 1);
  assert.ok(!answer.steps.some(step => step.startsWith('Not checked')));
});
