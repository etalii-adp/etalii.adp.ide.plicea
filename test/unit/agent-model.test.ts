/* Option A (etalii.adp spec 115, SC-001, SC-003): a question is sent to a model through each of the four APIs, with
   the whole conversation, to the address that was set and nowhere else, with the key as that API takes it; the answer
   is the model's words, and a failure is said in words that never hold the key. A small server stands in for each API. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { create } from '@bufbuild/protobuf';
import { AgentMessageSchema, Author, ConversationSchema } from '../../src/core/storage/gen/adp/storage/v1/agent_pb';
import { askModel } from '../../src/core/service/workspace/agent/model/ask-model';
import {
  MAX_TOKENS,
  requestOf,
  serverToolsOf,
  defersTools,
  type ModelApi,
} from '../../src/core/service/workspace/agent/model';
import { MOST_ROUNDS, type ModelTools } from '../../src/core/service/workspace/agent/model/answers';
import { wrongArgs } from '../../src/core/service/workspace/agent/tools';
import { membersIn } from '../../src/core/platform/fields';

interface Seen {
  path: string;
  headers: IncomingMessage['headers'];
  body: Record<string, unknown>;
}
const seen: Seen[] = [];
let reply: (seen: Seen) => { status: number; body: unknown; events?: unknown[] | undefined } = () => ({
  status: 500,
  body: {},
});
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
        if (at === events.length) {
          return void response.end();
        }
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
    path: '/v1/responses',
    body: {
      status: 'completed',
      output: [
        { type: 'reasoning', id: 'rs_1', summary: [], encrypted_content: 'enc' },
        { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'A map of bounded contexts.' }] },
      ],
    },
    key: one => one.headers.authorization,
  },
  'openai-compatible': {
    path: '/v1/chat/completions',
    body: { choices: [{ message: { content: 'A map of bounded contexts.' } }] },
    key: one => one.headers.authorization,
  },
  gemini: {
    path: '/v1beta/models/m-1:streamGenerateContent?alt=sse',
    body: { candidates: [{ content: { parts: [{ text: 'A map of ' }, { text: 'bounded contexts.' }] } }] },
    key: one => one.headers['x-goog-api-key'] as string,
  },
};

for (const [api, expected] of membersIn(answers)) {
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
    assert.equal(present(seen[0], 'seen[0]').path, expected.path);
    assert.match(expected.key(present(seen[0], 'seen[0]')) ?? '', new RegExp(KEY));
    const sent = JSON.stringify(present(seen[0], 'seen[0]').body);
    for (const said of ['Hello', 'Hi, what can I do?', 'What is a context map?', 'You are Plicea.']) {
      assert.ok(sent.includes(said), `${said} is not sent`);
    }
    /* no tool is offered to the model (FR-017) */
    assert.doesNotMatch(sent, /"tools"|"functions"|functionDeclarations/);
  });
}

test('an address that already names the path of the API is taken as it is', async () => {
  seen.length = 0;
  reply = () => ({ status: 200, body: answers['openai-compatible'].body });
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
  assert.equal(present(seen[0], 'seen[0]').headers.authorization, undefined);
});

test('a refusal of the server is said in its words, without the key', async () => {
  reply = () => ({ status: 401, body: { error: { message: `Invalid key ${KEY}` } } });
  const answer = await askModel({ api: 'openai', endpoint: base, model: 'm', key: KEY }, 's', conversation);
  assert.match(answer.text, /^OpenAI answered 401: Invalid key/);
  assert.ok(!answer.text.includes(KEY));
});

test('a server that does not answer in time, or cannot be reached, is said so', async () => {
  reply = () => ({ status: 200, body: answers.openai.body });
  const slow = createServer(() => undefined);
  await new Promise<void>(done => slow.listen(0, '127.0.0.1', done));
  const answer = await askModel(
    { api: 'openai', endpoint: `http://127.0.0.1:${(slow.address() as AddressInfo).port}`, model: 'm-1', key: KEY },
    's',
    conversation,
    () => undefined,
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
    path: '/v1/responses',
    events: [
      { type: 'response.created', response: { status: 'in_progress' } },
      {
        type: 'response.output_item.added',
        output_index: 0,
        item: { type: 'message', role: 'assistant', content: [] },
      },
      { type: 'response.output_text.delta', output_index: 0, delta: 'A map ' },
      { type: 'response.output_text.delta', output_index: 0, delta: 'of **contexts**.' },
      { type: 'response.completed', response: { status: 'completed' } },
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

for (const [api, expected] of membersIn(streams)) {
  test(`${api}: a streamed answer is told as it comes, and is whole at the end`, async () => {
    seen.length = 0;
    reply = () => ({ status: 200, body: {}, events: expected.events });
    const told: string[] = [];
    const answer = await askModel({ api, endpoint: base, model: 'm-1', key: KEY }, 's', conversation, text =>
      told.push(text),
    );
    assert.equal(present(seen[0], 'seen[0]').path, expected.path);
    assert.deepEqual(told, ['A map ', 'A map of **contexts**.']);
    assert.equal(answer.text, 'A map of **contexts**.');
  });
}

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

/* An experiment beyond spec 115: the functions of Plicea are offered to the model; each one it calls is run, and it is
   asked again with what the function answered, until it answers in words alone. */
const offered = {
  tools: [
    {
      name: 'causal_loop_add_variable',
      description: 'Adds a variable.',
      parameters: {
        type: 'object' as const,
        properties: {
          item: { type: 'string' as const, description: 'The id.' },
          name: { type: 'string' as const, description: 'Its name.' },
        },
        required: ['item', 'name'],
      },
    },
  ],
  ran: [] as Array<{ name: string; args: Readonly<Record<string, unknown>> }>,
  run(name: string, args: Readonly<Record<string, unknown>>) {
    this.ran.push({ name, args });
    return Promise.resolve({
      said: `Added "${String(args.name)}".`,
      changed: ['cld1'],
      step: `Add ${String(args.name)} in Loops`,
    });
  },
};
/* each API, and an OpenAI-compatible server that streams its calls through chat completions */
type Calling = ModelApi | 'openai-compatible-streamed';
const apiOf = (one: Calling): ModelApi => (one === 'openai-compatible-streamed' ? 'openai-compatible' : one);
const calling: Record<
  Calling,
  {
    first: { events?: unknown[]; body?: unknown };
    second: unknown[];
    result: (body: Record<string, unknown>) => unknown;
  }
> = {
  anthropic: {
    first: {
      events: [
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Adding it.' } },
        {
          type: 'content_block_start',
          index: 1,
          content_block: { type: 'tool_use', id: 'toolu_1', name: 'causal_loop_add_variable', input: {} },
        },
        { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"item":"cld1",' } },
        {
          type: 'content_block_delta',
          index: 1,
          delta: { type: 'input_json_delta', partial_json: '"name":"Profit"}' },
        },
        { type: 'message_delta', delta: { stop_reason: 'tool_use' } },
      ],
    },
    second: [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }],
    result: body => present((body.messages as Array<{ content: unknown }>).at(-1), 'the value').content,
  },
  openai: {
    /* OpenAI's Responses API: reasoning, then a call whose arguments come in parts */
    first: {
      events: [
        {
          type: 'response.output_item.done',
          output_index: 0,
          item: { type: 'reasoning', id: 'rs_1', summary: [], encrypted_content: 'enc' },
        },
        {
          type: 'response.output_item.added',
          output_index: 1,
          item: {
            type: 'function_call',
            id: 'fc_1',
            call_id: 'call_1',
            name: 'causal_loop_add_variable',
            arguments: '',
          },
        },
        { type: 'response.function_call_arguments.delta', output_index: 1, delta: '{"item":"cld1",' },
        { type: 'response.function_call_arguments.delta', output_index: 1, delta: '"name":"Profit"}' },
        { type: 'response.completed', response: { status: 'completed' } },
      ],
    },
    second: [{ type: 'response.output_text.delta', output_index: 0, delta: 'Done.' }],
    result: body => (body.input as unknown[]).slice(-3),
  },
  'openai-compatible-streamed': {
    first: {
      events: [
        {
          choices: [
            {
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: 'call_1',
                    function: { name: 'causal_loop_add_variable', arguments: '{"item":"cld1",' },
                  },
                ],
              },
            },
          ],
        },
        { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '"name":"Profit"}' } }] } }] },
        '[DONE]',
      ],
    },
    second: [{ choices: [{ delta: { content: 'Done.' } }] }, '[DONE]'],
    result: body => (body.messages as unknown[]).slice(-1),
  },
  'openai-compatible': {
    /* a server that answers at once, whole */
    first: {
      body: {
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  id: 'c9',
                  type: 'function',
                  function: { name: 'causal_loop_add_variable', arguments: '{"item":"cld1","name":"Profit"}' },
                },
              ],
            },
          },
        ],
      },
    },
    second: [{ choices: [{ delta: { content: 'Done.' } }] }],
    result: body => (body.messages as unknown[]).slice(-1),
  },
  gemini: {
    first: {
      events: [
        {
          candidates: [
            {
              content: {
                parts: [
                  {
                    functionCall: { name: 'causal_loop_add_variable', args: { item: 'cld1', name: 'Profit' } },
                    thoughtSignature: 'sig',
                  },
                ],
              },
            },
          ],
        },
      ],
    },
    second: [{ candidates: [{ content: { parts: [{ text: 'Done.' }] } }] }],
    result: body => (body.contents as unknown[]).slice(-2),
  },
};
const results: Record<Calling, unknown> = {
  anthropic: [
    { type: 'tool_result', tool_use_id: 'toolu_1', content: 'Added "Profit".', cache_control: { type: 'ephemeral' } },
  ],
  openai: [
    { type: 'reasoning', id: 'rs_1', summary: [], encrypted_content: 'enc' },
    {
      type: 'function_call',
      call_id: 'call_1',
      name: 'causal_loop_add_variable',
      arguments: '{"item":"cld1","name":"Profit"}',
    },
    { type: 'function_call_output', call_id: 'call_1', output: 'Added "Profit".' },
  ],
  'openai-compatible-streamed': [{ role: 'tool', tool_call_id: 'call_1', content: 'Added "Profit".' }],
  'openai-compatible': [{ role: 'tool', tool_call_id: 'c9', content: 'Added "Profit".' }],
  gemini: [
    {
      role: 'model',
      parts: [
        {
          functionCall: { name: 'causal_loop_add_variable', args: { item: 'cld1', name: 'Profit' } },
          thoughtSignature: 'sig',
        },
      ],
    },
    {
      role: 'user',
      parts: [{ functionResponse: { name: 'causal_loop_add_variable', response: { result: 'Added "Profit".' } } }],
    },
  ],
};

for (const [one, expected] of membersIn(calling)) {
  test(`${one}: a function the model calls is run, and the model is asked again with what it answered`, async () => {
    seen.length = 0;
    offered.ran.length = 0;
    reply = () =>
      seen.length === 1
        ? { status: 200, body: expected.first.body ?? {}, events: expected.first.events }
        : { status: 200, body: {}, events: expected.second };
    const told: string[][] = [];
    const api = apiOf(one);
    const answer = await askModel(
      { api, endpoint: base, model: 'm-1', key: KEY },
      's',
      conversation,
      (_text, steps) => told.push([...steps]),
      undefined,
      offered,
    );
    assert.equal(seen.length, 2);
    assert.deepEqual(offered.ran, [{ name: 'causal_loop_add_variable', args: { item: 'cld1', name: 'Profit' } }]);
    assert.deepEqual(expected.result(present(seen[1], 'seen[1]').body), results[one]);
    /* the function is offered in the API's own form, both times */
    assert.match(JSON.stringify(present(seen[0], 'seen[0]').body), /causal_loop_add_variable/);
    assert.equal(answer.text, api === 'anthropic' ? 'Adding it.\n\nDone.' : 'Done.');
    assert.deepEqual(answer.itemIds, ['cld1']);
    assert.deepEqual(answer.steps, [
      'Asked m-1 through ' +
        {
          anthropic: 'Anthropic Messages',
          openai: 'OpenAI',
          gemini: 'Google Gemini',
          'openai-compatible': 'an OpenAI-compatible API',
        }[api],
      'Add Profit in Loops',
    ]);
    assert.ok(
      told.some(steps => steps.includes('Add Profit in Loops')),
      'the step is told as it is done',
    );
  });
}

/* A function may show the model a file, as a PDF file: each API is sent it as it takes one, and a model that takes none
   is told so in words. */
const PDF = { name: 'Policy.pdf', mediaType: 'application/pdf' as const, bytes: new TextEncoder().encode('%PDF-') };
const DATA = Buffer.from(PDF.bytes).toString('base64');
const files: Record<Calling, unknown> = {
  anthropic: {
    type: 'document',
    source: { type: 'base64', media_type: 'application/pdf', data: DATA },
    title: 'Policy.pdf',
  },
  openai: { type: 'input_file', filename: 'Policy.pdf', file_data: `data:application/pdf;base64,${DATA}` },
  gemini: { inlineData: { mimeType: 'application/pdf', data: DATA, displayName: 'Policy.pdf' } },
  'openai-compatible': undefined,
  'openai-compatible-streamed': undefined,
};
for (const [one, file] of membersIn(files)) {
  test(`${one}: a file a function shows is ${file ? 'sent to the model' : 'said not to be shown'}`, async () => {
    const showing = { ...offered, run: () => Promise.resolve({ said: 'Three pages.', file: PDF }) };
    const { first, second, result } = calling[one];
    const sent = async (model: string): Promise<string> => {
      seen.length = 0;
      reply = () =>
        seen.length === 1
          ? { status: 200, body: first.body ?? {}, events: first.events }
          : { status: 200, body: {}, events: second };
      const settings = { api: apiOf(one), endpoint: base, model, key: KEY };
      await askModel(settings, 's', conversation, () => undefined, undefined, showing);
      return JSON.stringify(result(present(seen[1], 'seen[1]').body));
    };
    const said = await sent('gemini-3-pro');
    if (file) {
      assert.ok(said.includes(JSON.stringify(file)), said);
      assert.match(said, /Three pages/);
    } else {
      assert.match(said, /is not shown, as gemini-3-pro is not sent files/);
    }
    if (one === 'gemini') {
      assert.match(await sent('gemini-2.5-pro'), /is not shown, as gemini-2.5-pro is not sent files/);
    }
  });
}

test('a model that keeps calling functions is stopped', async () => {
  seen.length = 0;
  reply = () => ({
    status: 200,
    body: present(calling['openai-compatible'].first.body, "calling['openai-compatible'].first.body"),
  });
  const answer = await askModel(
    { api: 'openai-compatible', endpoint: base, model: 'm-1', key: '' },
    's',
    conversation,
    () => undefined,
    undefined,
    offered,
  );
  assert.equal(seen.length, 10);
  assert.equal(answer.text, '(Stopped: m-1 made the same call 10 times and was answered the same.)');
});

test('long work goes on past many calls, and ends only where it never does', async () => {
  const settings = { api: 'openai-compatible' as const, endpoint: base, model: 'm-1', key: '' };
  const working = (): ModelTools => {
    let step = 0;
    return { ...offered, run: () => Promise.resolve({ said: `Step ${++step}.` }) };
  };
  const { first, second } = calling['openai-compatible'];
  /* a tool that is written takes more than a hundred calls */
  seen.length = 0;
  reply = () =>
    seen.length <= 120 ? { status: 200, body: first.body ?? {} } : { status: 200, body: {}, events: second };
  const done = await askModel(settings, 's', conversation, () => undefined, undefined, working());
  assert.equal(seen.length, 121);
  assert.doesNotMatch(done.text, /Stopped/);

  seen.length = 0;
  reply = () => ({ status: 200, body: first.body ?? {} });
  const never = await askModel(settings, 's', conversation, () => undefined, undefined, working());
  assert.equal(seen.length, MOST_ROUNDS + 1);
  assert.match(never.text, /called functions 250 times in one answer\. Ask it to go on/);
});

/* Peter, 2026-12-28: an agent read of a function in the guide of a tool, looked for it twice, and was not shown it. */
test('anthropic: the functions of a tool that are deferred are all shown where the model names the tool', async () => {
  const tools: ModelTools = {
    tools: [
      { name: 'list_items', description: 'Lists.', parameters: { type: 'object', properties: {} } },
      ...['guide', 'write_files'].map(name => ({
        name: `tool_builder_${name}`,
        description: 'Works.',
        parameters: { type: 'object' as const, properties: {} },
        family: 'tool_builder',
        deferrable: true,
      })),
    ],
    run: name => Promise.resolve({ said: `Ran ${name}.` }),
  };
  const call = (id: string, name: string, input: object) => ({
    status: 200,
    body: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input }] },
  });
  seen.length = 0;
  reply = () =>
    [
      call('a', 'show_functions', { tool: 'tool_builder' }),
      call('b', 'tool_builder_write_files', {}),
      call('c', 'show_functions', { tool: 'nothing' }),
    ][seen.length - 1] ?? { status: 200, body: { content: [{ type: 'text', text: 'Done.' }] } };
  const settings = { api: 'anthropic' as const, endpoint: base, model: 'claude-haiku-5-5', key: KEY, deferTools: true };
  const answer = await askModel(settings, 's', conversation, () => undefined, undefined, tools);
  assert.equal(answer.text, 'Done.');
  const answered = seen.slice(1).map(one => {
    const content = present((one.body.messages as Array<{ content: unknown }>).at(-1), 'the last message').content;
    return present((content as Array<Record<string, unknown>>)[0], 'its block');
  });
  assert.deepEqual(present(answered[0], 'the first').content, [
    { type: 'tool_reference', tool_name: 'tool_builder_guide' },
    { type: 'tool_reference', tool_name: 'tool_builder_write_files' },
  ]);
  assert.equal(present(answered[1], 'the second').content, 'Ran tool_builder_write_files.');
  assert.match(
    String(present(answered[2], 'the third').content),
    /No tool is called "nothing". There are tool_builder/,
  );
  /* each request reads again what the one before it sent, and marks no more than the four places the API takes */
  for (const one of seen) {
    assert.ok(JSON.stringify(one.body).split('"cache_control"').length - 1 <= 4);
  }
  assert.ok('cache_control' in present(answered[2], 'the third'));
  assert.deepEqual(answer.steps.slice(1, 3), [
    'Looked at the functions of tool builder',
    'Called tool_builder_write_files',
  ]);
  /* where nothing is deferred there is nothing to show */
  seen.length = 0;
  reply = () => ({ status: 200, body: { content: [{ type: 'text', text: 'Done.' }] } });
  await askModel({ ...settings, deferTools: false }, 's', conversation, () => undefined, undefined, tools);
  assert.doesNotMatch(JSON.stringify(present(seen[0], 'the request').body.tools), /show_functions/);
});

/* What a model thinks comes back with what its functions answered, as Claude's API asks; a call that came cut off at
   the length allowed is not run, and is answered so; a model that stops without a word is asked to go on. */
test('anthropic: its thinking is given back unchanged with what the functions answered', async () => {
  seen.length = 0;
  offered.ran.length = 0;
  reply = () =>
    seen.length === 1
      ? {
          status: 200,
          body: {},
          events: [
            { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
            { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Add it.' } },
            { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig-1' } },
            {
              type: 'content_block_start',
              index: 1,
              content_block: { type: 'tool_use', id: 'toolu_1', name: 'causal_loop_add_variable', input: {} },
            },
            {
              type: 'content_block_delta',
              index: 1,
              delta: { type: 'input_json_delta', partial_json: '{"item":"cld1","name":"Profit"}' },
            },
            { type: 'message_delta', delta: { stop_reason: 'tool_use' } },
          ],
        }
      : {
          status: 200,
          body: {},
          events: [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }],
        };
  const answer = await askModel(
    { api: 'anthropic', endpoint: base, model: 'm-1', key: KEY },
    's',
    conversation,
    () => undefined,
    undefined,
    offered,
  );
  assert.equal(answer.text, 'Done.');
  assert.equal(present(seen[0], 'seen[0]').body.max_tokens, MAX_TOKENS);
  assert.deepEqual(
    present((present(seen[1], 'seen[1]').body.messages as Array<{ content: unknown }>).at(-2), 'the value').content,
    [
      { type: 'thinking', thinking: 'Add it.', signature: 'sig-1' },
      { type: 'tool_use', id: 'toolu_1', name: 'causal_loop_add_variable', input: { item: 'cld1', name: 'Profit' } },
    ],
  );
});

/* The answer grows in the conversation while it comes (conversations.ts keeps it there as partial tells it): what the
   model said before it called a function must not go back as a turn of the conversation, or what came before its
   thinking changes between the requests of one answer and Claude's API refuses the thinking as "bound to a different
   conversation". Every request of one answer sends the conversation as it was asked. */
test('anthropic: the answer growing in the conversation is not sent back, so its thinking keeps its conversation', async () => {
  seen.length = 0;
  offered.ran.length = 0;
  reply = () =>
    seen.length === 1
      ? {
          status: 200,
          body: {},
          events: [
            { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
            { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig-1' } },
            { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
            { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Adding it.' } },
            {
              type: 'content_block_start',
              index: 2,
              content_block: { type: 'tool_use', id: 'toolu_1', name: 'causal_loop_add_variable', input: {} },
            },
            {
              type: 'content_block_delta',
              index: 2,
              delta: { type: 'input_json_delta', partial_json: '{"item":"cld1","name":"Profit"}' },
            },
            { type: 'message_delta', delta: { stop_reason: 'tool_use' } },
          ],
        }
      : {
          status: 200,
          body: {},
          events: [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }],
        };
  const talk = create(ConversationSchema, { messages: [...conversation.messages] });
  let growing: { text: string } | undefined;
  const answer = await askModel(
    { api: 'anthropic', endpoint: base, model: 'm-1', key: KEY },
    's',
    talk,
    text => {
      if (!growing) {
        talk.messages.push(create(AgentMessageSchema, { author: Author.AGENT, text }));
        growing = present(talk.messages.at(-1), 'talk.messages.at(-1)');
      } else {
        growing.text = text;
      }
    },
    undefined,
    offered,
  );
  assert.equal(answer.text, 'Adding it.\n\nDone.');
  assert.equal(seen.length, 2);
  const first = present(seen[0], 'seen[0]').body.messages as unknown[];
  const second = present(seen[1], 'seen[1]').body.messages as Array<{ role: string; content: unknown }>;
  /* the second request is the first with what was said and answered after it, and nothing between */
  assert.deepEqual(second.slice(0, first.length), first);
  assert.equal(second.length, first.length + 2);
  assert.deepEqual((present(second[first.length], 'second[first.length]').content as unknown[])[0], {
    type: 'thinking',
    thinking: '',
    signature: 'sig-1',
  });
  assert.equal(talk.messages.length, conversation.messages.length + 1, 'the answer still grows in the conversation');
});

test('anthropic: a call cut off at the length allowed is not run, and the model is told so', async () => {
  seen.length = 0;
  offered.ran.length = 0;
  reply = () =>
    seen.length === 1
      ? {
          status: 200,
          body: {},
          events: [
            {
              type: 'content_block_start',
              index: 0,
              content_block: { type: 'tool_use', id: 'toolu_1', name: 'causal_loop_add_variable', input: {} },
            },
            {
              type: 'content_block_delta',
              index: 0,
              delta: { type: 'input_json_delta', partial_json: '{"item":"cld1","name":"Profit"}' },
            },
            {
              type: 'content_block_start',
              index: 1,
              content_block: { type: 'tool_use', id: 'toolu_2', name: 'causal_loop_add_variable', input: {} },
            },
            { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"item":"cl' } },
            { type: 'message_delta', delta: { stop_reason: 'max_tokens' } },
          ],
        }
      : {
          status: 200,
          body: {},
          events: [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }],
        };
  const answer = await askModel(
    { api: 'anthropic', endpoint: base, model: 'm-1', key: KEY },
    's',
    conversation,
    () => undefined,
    undefined,
    offered,
  );
  assert.deepEqual(offered.ran, [{ name: 'causal_loop_add_variable', args: { item: 'cld1', name: 'Profit' } }]);
  const results = present(
    (
      present(seen[1], 'seen[1]').body.messages as Array<{ content: Array<{ is_error?: boolean; content: string }> }>
    ).at(-1),
    'the value',
  ).content;
  assert.equal(results.length, 2);
  assert.equal(present(results[1], 'results[1]').is_error, true);
  assert.match(present(results[1], 'results[1]').content, /cut off/);
  assert.match(answer.steps.join('\n'), /causal_loop_add_variable was refused: This call was not run/);
});

for (const api of ['anthropic', 'openai', 'openai-compatible'] as const) {
  test(`${api}: a model that stops without a word is asked to go on, and its answer is given`, async () => {
    seen.length = 0;
    offered.ran.length = 0;
    const said = (text: string): unknown[] =>
      api === 'anthropic'
        ? [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }]
        : api === 'openai'
          ? [{ type: 'response.output_text.delta', output_index: 0, delta: text }]
          : [{ choices: [{ delta: { content: text } }] }, '[DONE]'];
    const silent = {
      anthropic: [{ type: 'message_delta', delta: { stop_reason: 'end_turn' } }],
      openai: [{ type: 'response.completed', response: { status: 'completed', output: [] } }],
      'openai-compatible': [{ choices: [{ delta: {}, finish_reason: 'stop' }] }, '[DONE]'],
    }[api];
    reply = () =>
      seen.length === 1 ? { status: 200, body: {}, events: silent } : { status: 200, body: {}, events: said('Done.') };
    const answer = await askModel(
      { api, endpoint: base, model: 'm-1', key: KEY },
      's',
      conversation,
      () => undefined,
      undefined,
      offered,
    );
    assert.equal(seen.length, 2);
    assert.equal(answer.text, 'Done.');
    assert.match(
      JSON.stringify(
        ((present(seen[1], 'seen[1]').body.messages ?? present(seen[1], 'seen[1]').body.input) as unknown[]).at(-1),
      ),
      /Go on/,
    );
    assert.match(answer.steps.join('\n'), /stopped without a word/);
  });
}

/* OpenAI is asked through its Responses API, which takes functions together with a model's reasoning (gpt-6-luna's
   chat completions refuse them); an address that names chat completions is asked there, and an OpenAI-compatible
   server is asked there unless its address names the Responses API. */
test('openai: functions go to the Responses API with the reasoning kept, and nothing is stored', () => {
  const settings = { api: 'openai' as const, endpoint: 'https://api.openai.com/v1', model: 'gpt-6-luna', key: KEY };
  const { url, body } = requestOf(settings, 'You are Plicea.', conversation, true, offered.tools);
  assert.equal(url, 'https://api.openai.com/v1/responses');
  const sent = body as Record<string, unknown>;
  assert.equal(sent.store, false);
  assert.deepEqual(sent.include, ['reasoning.encrypted_content']);
  assert.equal(sent.instructions, 'You are Plicea.');
  assert.equal(sent.max_output_tokens, MAX_TOKENS);
  assert.equal(sent.reasoning_effort, undefined);
  assert.deepEqual(sent.tools, [
    {
      type: 'function',
      name: 'causal_loop_add_variable',
      description: 'Adds a variable.',
      parameters: present(offered.tools[0], 'offered.tools[0]').parameters,
      strict: false,
    },
  ]);
  assert.deepEqual((sent.input as unknown[])[0], { role: 'user', content: 'Hello' });
  assert.equal(requestOf({ ...settings, endpoint: 'https://api.openai.com/v1/responses' }, 's', conversation).url, url);
  assert.equal(
    requestOf({ ...settings, endpoint: 'https://api.openai.com/v1/chat/completions' }, 's', conversation).url,
    'https://api.openai.com/v1/chat/completions',
  );
  assert.equal(
    requestOf({ ...settings, api: 'openai-compatible', endpoint: 'http://localhost:11434/v1' }, 's', conversation).url,
    'http://localhost:11434/v1/chat/completions',
  );
  assert.equal(
    requestOf(
      { ...settings, api: 'openai-compatible', endpoint: 'http://localhost:11434/v1/responses' },
      's',
      conversation,
    ).url,
    'http://localhost:11434/v1/responses',
  );
});

test('openai: a model that refuses to give its reasoning is asked again without, for the rest of the answer', async () => {
  seen.length = 0;
  offered.ran.length = 0;
  reply = one =>
    one.body.include
      ? { status: 400, body: { error: { message: 'Encrypted content is not supported with this model.' } } }
      : seen.filter(each => !each.body.include).length === 1
        ? { status: 200, body: calling.openai.first.body ?? {}, events: calling.openai.first.events }
        : { status: 200, body: {}, events: calling.openai.second };
  const answer = await askModel(
    { api: 'openai', endpoint: base, model: 'gpt-4o', key: KEY },
    's',
    conversation,
    () => undefined,
    undefined,
    offered,
  );
  assert.equal(answer.text, 'Done.');
  assert.deepEqual(
    seen.map(one => !!one.body.include),
    [true, false, false],
  );
});

test('openai: an error the Responses API streams is said, and what came before it kept', async () => {
  reply = () => ({
    status: 200,
    body: {},
    events: [
      { type: 'response.output_text.delta', output_index: 0, delta: 'Half' },
      { type: 'response.failed', response: { status: 'failed', error: { message: 'Server overloaded' } } },
    ],
  });
  const answer = await askModel({ api: 'openai', endpoint: base, model: 'm', key: KEY }, 's', conversation);
  assert.equal(answer.text, 'Half\n\n(Server overloaded)');
});

test('every argument a function is given is held to its parameters before it runs', () => {
  const parameters = present(offered.tools[0], 'offered.tools[0]').parameters;
  assert.equal(wrongArgs(parameters, { item: 'cld1', name: 'Profit' }), undefined);
  assert.match(present(wrongArgs(parameters, { name: 'Profit' }), 'what wrongArgs answers'), /"item" is missing/);
  assert.match(
    present(wrongArgs(parameters, { item: '  ', name: 'Profit' }), 'what wrongArgs answers'),
    /"item" is missing/,
  );
  assert.match(
    present(wrongArgs(parameters, { item: 'cld1', name: 3 }), 'what wrongArgs answers'),
    /"name" must be a string, not 3/,
  );
  assert.match(
    present(wrongArgs(parameters, { item: 'cld1', name: 'P', x: 1 }), 'what wrongArgs answers'),
    /takes no "x"/,
  );
  assert.match(
    present(
      wrongArgs(
        { type: 'object', properties: { sign: { type: 'string', description: 's', enum: ['+', '-'] } } },
        { sign: '*' },
      ),
      'what wrongArgs answers',
    ),
    /"sign" must be one of "\+", "-"/,
  );
});

/* Anthropic's server tools (web search, web fetch, code execution): offered where they are switched on and the API is
   Anthropic Messages, at the newest version the model takes; what they did is told in the answer's steps, the pages the
   answer cites are listed after it, and an answer Anthropic paused while they worked is asked to go on, unchanged. */
test('the server tools that are switched on are offered to Claude, at the version its model takes', () => {
  assert.deepEqual(serverToolsOf('claude-opus-5-5', ['web_search', 'web_fetch', 'code_execution']), [
    { type: 'web_search_20260318', name: 'web_search' },
    { type: 'web_fetch_20260318', name: 'web_fetch' },
    { type: 'code_execution_20260521', name: 'code_execution' },
  ]);
  assert.deepEqual(serverToolsOf('claude-opus-4-8', ['web_search']), [
    { type: 'web_search_20260318', name: 'web_search' },
  ]);
  for (const older of [
    'claude-sonnet-4-5',
    'claude-sonnet-4-5-20250929',
    'claude-opus-4-20250514',
    'claude-3-7-sonnet-latest',
  ]) {
    assert.deepEqual(
      serverToolsOf(older, ['web_fetch', 'web_search']),
      [
        { type: 'web_search_20250305', name: 'web_search' },
        { type: 'web_fetch_20250910', name: 'web_fetch' },
      ],
      older,
    );
  }
  assert.deepEqual(serverToolsOf('claude-opus-5-5', []), []);
  /* beside the functions of Plicea, and with no other API */
  const settings = { api: 'anthropic' as const, endpoint: base, model: 'claude-opus-5-5', key: KEY };
  const anthropic = requestOf({ ...settings, serverTools: ['web_search'] }, 's', conversation, true, offered.tools)
    .body as { tools: Array<{ name: string; type?: string }> };
  assert.deepEqual(
    anthropic.tools.map(tool => tool.type ?? tool.name),
    ['causal_loop_add_variable', 'web_search_20260318'],
  );
  const alone = requestOf({ ...settings, serverTools: ['web_fetch'] }, 's', conversation).body as { tools: unknown[] };
  assert.deepEqual(alone.tools, [{ type: 'web_fetch_20260318', name: 'web_fetch' }]);
  assert.equal('tools' in (requestOf(settings, 's', conversation).body as object), false);
  const openai = requestOf({ ...settings, api: 'openai', serverTools: ['web_search'] }, 's', conversation);
  assert.doesNotMatch(JSON.stringify(openai.body), /web_search/);
});

/* the events of an answer in which Claude searched the web and cited what it found */
const SEARCHED = [
  { type: 'message_start', message: { container: { id: 'container_1' } } },
  {
    type: 'content_block_start',
    index: 0,
    content_block: { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: {} },
  },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"context ' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: 'map"}' } },
  {
    type: 'content_block_start',
    index: 1,
    content_block: {
      type: 'web_search_tool_result',
      tool_use_id: 'srvtoolu_1',
      content: [
        { type: 'web_search_result', url: 'https://example.org/map', title: 'Context map', encrypted_content: 'e1' },
      ],
    },
  },
  { type: 'content_block_start', index: 2, content_block: { type: 'text', text: '', citations: [] } },
  { type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: 'A map of bounded contexts.' } },
  {
    type: 'content_block_delta',
    index: 2,
    delta: {
      type: 'citations_delta',
      citation: {
        type: 'web_search_result_location',
        url: 'https://example.org/map',
        title: 'Context [map] (DDD)',
        cited_text: 'A context map…',
        encrypted_index: 'i1',
      },
    },
  },
];

test('anthropic: a web search is told in the steps, and the pages the answer cites are listed after it', async () => {
  seen.length = 0;
  reply = () => ({
    status: 200,
    body: {},
    events: [...SEARCHED, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }],
  });
  const answer = await askModel(
    { api: 'anthropic', endpoint: base, model: 'claude-opus-5-5', key: KEY, serverTools: ['web_search'] },
    's',
    conversation,
  );
  assert.equal(seen.length, 1);
  assert.deepEqual((present(seen[0], 'seen[0]').body.tools as unknown[]).at(-1), {
    type: 'web_search_20260318',
    name: 'web_search',
  });
  assert.equal(
    answer.text,
    'A map of bounded contexts.\n\n**Sources**\n\n- [Context \\[map\\] (DDD)](https://example.org/map)',
  );
  assert.ok(answer.steps.includes('Searched the web for “context map”'), answer.steps.join(' | '));
});

test('anthropic: an answer paused while its server tools work goes on, with what it said given back unchanged', async () => {
  seen.length = 0;
  reply = () =>
    seen.length === 1
      ? {
          status: 200,
          body: {},
          events: [...SEARCHED.slice(0, 4), { type: 'message_delta', delta: { stop_reason: 'pause_turn' } }],
        }
      : {
          status: 200,
          body: {},
          events: [
            ...SEARCHED.slice(4).map(event => ({ ...event, index: (event as { index: number }).index - 1 })),
            { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
          ],
        };
  const answer = await askModel(
    { api: 'anthropic', endpoint: base, model: 'claude-opus-5-5', key: KEY, serverTools: ['web_search'] },
    's',
    conversation,
    () => undefined,
    undefined,
    offered,
  );
  assert.equal(seen.length, 2);
  const messages = present(seen[1], 'seen[1]').body.messages as Array<{ role: string; content: unknown }>;
  /* no word is added: the call of the server tool goes back whole, as the last part of the conversation */
  assert.deepEqual(messages.at(-1), {
    role: 'assistant',
    content: [{ type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'context map' } }],
  });
  /* the sandbox it ran in goes with the next request */
  assert.equal(present(seen[1], 'seen[1]').body.container, 'container_1');
  assert.match(answer.text, /^A map of bounded contexts\.\n\n\*\*Sources\*\*/);
});

test('anthropic: what a server tool answered goes back with what the functions answered; a failure is a step', async () => {
  seen.length = 0;
  offered.ran.length = 0;
  reply = () =>
    seen.length === 1
      ? {
          status: 200,
          body: {
            stop_reason: 'tool_use',
            content: [
              { type: 'server_tool_use', id: 'srvtoolu_2', name: 'web_fetch', input: { url: 'https://example.org/a' } },
              {
                type: 'web_fetch_tool_result',
                tool_use_id: 'srvtoolu_2',
                content: { type: 'web_fetch_tool_error', error_code: 'url_not_accessible' },
              },
              {
                type: 'tool_use',
                id: 'toolu_2',
                name: 'causal_loop_add_variable',
                input: { item: 'cld1', name: 'Profit' },
              },
            ],
          },
        }
      : { status: 200, body: { content: [{ type: 'text', text: 'Done.' }] } };
  const answer = await askModel(
    { api: 'anthropic', endpoint: base, model: 'claude-opus-5-5', key: KEY, serverTools: ['web_fetch'] },
    's',
    conversation,
    () => undefined,
    undefined,
    offered,
  );
  assert.equal(answer.text, 'Done.');
  assert.deepEqual(
    present((present(seen[1], 'seen[1]').body.messages as Array<{ content: unknown }>).at(-2), 'the value').content,
    [
      { type: 'server_tool_use', id: 'srvtoolu_2', name: 'web_fetch', input: { url: 'https://example.org/a' } },
      {
        type: 'web_fetch_tool_result',
        tool_use_id: 'srvtoolu_2',
        content: { type: 'web_fetch_tool_error', error_code: 'url_not_accessible' },
      },
      { type: 'tool_use', id: 'toolu_2', name: 'causal_loop_add_variable', input: { item: 'cld1', name: 'Profit' } },
    ],
  );
  assert.ok(answer.steps.includes('Read https://example.org/a'), answer.steps.join(' | '));
  assert.ok(answer.steps.includes('web fetch failed: url not accessible'), answer.steps.join(' | '));
});

/* An experiment: with Anthropic Messages, the functions of the tools other than the one in focus are left for the model
   to find with tool search, where it is switched on and the model takes it; every other API is shown them all. */
test('other tools’ functions are deferred to tool search with Anthropic alone, where it is on and the model takes it', () => {
  const tools = [
    { name: 'list_items', description: 'Lists.', parameters: { type: 'object' as const, properties: {} } },
    { name: 'causal_loop_add_variable', description: 'Adds.', parameters: { type: 'object' as const, properties: {} } },
    {
      name: 'mind_map_add_node',
      description: 'Adds.',
      parameters: { type: 'object' as const, properties: {} },
      deferrable: true,
    },
  ];
  const settings = { api: 'anthropic' as const, endpoint: base, model: 'claude-opus-5-5', key: KEY, deferTools: true };
  const body = (one: Parameters<typeof requestOf>[0]) =>
    requestOf(one, 's', conversation, true, tools).body as {
      system: [{ text: string }];
      tools: Array<{ name: string; type?: string; defer_loading?: boolean }>;
    };
  const deferred = body(settings);
  assert.deepEqual(
    deferred.tools.map(tool => [tool.type ?? tool.name, tool.defer_loading ?? false]),
    [
      ['tool_search_tool_bm25_20251119', false],
      ['list_items', false],
      ['causal_loop_add_variable', false],
      ['mind_map_add_node', true],
    ],
  );
  assert.match(deferred.system[0].text, /^s\n\n.*tool_search_tool_bm25/s);
  assert.ok(defersTools(settings, tools));
  /* switched off, with a model that takes no tool search, with nothing to defer, and with any other API: all shown */
  for (const one of [
    { ...settings, deferTools: false },
    { ...settings, model: 'claude-opus-4-1-20250805' },
    { ...settings, model: 'claude-3-5-haiku-latest' },
  ]) {
    const all = body(one);
    assert.equal(all.system[0].text, 's');
    assert.deepEqual(
      all.tools.map(tool => [tool.name, tool.defer_loading ?? false]),
      tools.map(tool => [tool.name, false]),
    );
  }
  assert.equal(defersTools(settings, tools.slice(0, 2)), false);
  assert.ok(defersTools({ ...settings, model: 'claude-sonnet-4-5' }, tools));
  for (const api of ['openai', 'openai-compatible', 'gemini'] as const) {
    assert.doesNotMatch(
      JSON.stringify(requestOf({ ...settings, api }, 's', conversation, true, tools).body),
      /defer_loading|tool_search/,
      api,
    );
  }
});
