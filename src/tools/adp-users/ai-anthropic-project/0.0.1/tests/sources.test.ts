/* The three sources of the Claude project viewer, read through a pretend ide-io (etalii.adp spec 119, contracts/
   sources.md): local Claude Code sessions from their .jsonl files, the Compliance API and Managed Agents from what
   Anthropic answers, each turned into the same projects, threads and messages; what a refusal says; and the plan
   usage, whose failure is a line and never a problem. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolCallIo, ToolListed, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { ComplianceSource } from '../service/calls/compliance';
import { LocalSource } from '../service/calls/local-source';
import { linesOf, messageOf } from '../service/calls/local';
import { ManagedSource, managedMessageOf } from '../service/calls/managed';
import { claudeFolderOf, sourceFor } from '../service/calls/source';
import { eventsIn } from '../service/calls/sse';
import { usageFor, windowOf } from '../service/calls/usage';
import { leading, nth, present } from '../../../../../core/platform/present';

const encoder = new TextEncoder();
const line = (value: object): string => JSON.stringify(value) + '\n';

/* a pretend computer: files by their paths, what was run, and what Anthropic answers by path */
function pretend(
  shown: Record<string, string>,
  answers: Record<string, (init?: RequestInit) => { status?: number; body: unknown }> = {},
) {
  const ran: Array<{ command: string; args: readonly string[]; root: string }> = [];
  const asked: Array<{ address: string; init?: RequestInit }> = [];
  const changed = 1_000_000;
  const io: ToolCallIo = {
    home: '/home/me',
    files: {
      read: path => {
        if (!(path in shown)) {
          return Promise.reject(new Error(`no ${path}`));
        }
        return Promise.resolve(encoder.encode(shown[path]));
      },
      readFrom: (path, at) => Promise.resolve(encoder.encode(shown[path] ?? '').slice(at)),
      list: folder => {
        const names = new Map<string, ToolListed>();
        for (const [path, text] of Object.entries(shown)) {
          if (!path.startsWith(folder + '/')) {
            continue;
          }
          const [name, ...rest] = leading(path.slice(folder.length + 1).split('/'), 1);
          names.set(name, { name, folder: rest.length > 0, size: text.length, changed });
        }
        if (!names.size) {
          return Promise.reject(new Error(`no ${folder}`));
        }
        return Promise.resolve([...names.values()]);
      },
      watch: () => () => undefined,
    },
    start: () =>
      Promise.resolve({
        pid: 0,
        stop: () => {
          /* not needed here */
        },
      }),
    run: (command, args, within) => {
      ran.push({ command, args, root: within.root });
      return Promise.resolve({ code: 0, out: '{}', err: '' });
    },
    locate: () => Promise.resolve(undefined),
    connect: () => {
      return Promise.reject(new Error('no program speaks here'));
    },
    call: () => Promise.reject(new Error('it calls no address of a person')),
    open: () => Promise.reject(new Error('it opens no connection')),
    ask: (address, init) => {
      asked.push({ address, ...(init ? { init } : {}) });
      const path = address.replace('https://api.anthropic.com', '');
      const answer = answers[nth(path.split('?'), 0)];
      if (!answer) {
        return Promise.resolve(new Response('{"error":{"message":"not here"}}', { status: 404 }));
      }
      const { status, body } = answer(init);
      return Promise.resolve(new Response(JSON.stringify(body), { status: status ?? 200 }));
    },
  };
  return { io, ran, asked };
}

const FOLDER = '/home/me/.claude';
const SESSION = '0b1c2d3e-aaaa-bbbb-cccc-1234567890ab';
const SESSION_FILE = `${FOLDER}/projects/-home-me-app/${SESSION}.jsonl`;
const SESSION_TEXT =
  line({ type: 'summary', summary: 'Fix the login page' }) +
  line({
    type: 'user',
    uuid: 'u1',
    cwd: '/home/me/app',
    timestamp: '2026-12-15T10:00:00Z',
    message: { role: 'user', content: 'Why does login fail?' },
  }) +
  line({
    type: 'assistant',
    uuid: 'a1',
    timestamp: '2026-12-15T10:00:05Z',
    message: {
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [
        { type: 'thinking', thinking: 'hidden' },
        { type: 'text', text: 'See [the docs](https://example.org).' },
        { type: 'tool_use', name: 'Read', input: { file_path: 'login.ts' } },
      ],
    },
  }) +
  line({
    type: 'user',
    uuid: 't1',
    message: { role: 'user', content: [{ type: 'tool_result', content: 'file text', is_error: false }] },
  }) +
  line({ type: 'assistant', uuid: 's1', isSidechain: true, message: { role: 'assistant', content: 'a side agent' } }) +
  '{"type":"user","uuid":"half';

test('a local Claude Code session is a thread, its lines its messages, and a line not yet whole waits', async () => {
  const { io } = pretend({ [SESSION_FILE]: SESSION_TEXT });
  const source = new LocalSource(io, FOLDER, 'claude');
  const projects = await source.projects();
  assert.deepEqual(
    projects.map(one => [one.id, one.name]),
    [['-home-me-app', '/home/me/app']],
  );
  const [thread] = leading(await source.threads('-home-me-app'), 1);
  assert.equal(thread.id, SESSION);
  assert.equal(thread.title, 'Fix the login page');
  assert.equal(thread.model, 'claude-opus-5-5');
  const read = await source.messages('-home-me-app', SESSION);
  assert.deepEqual(
    read.items.map(one => [one.id, one.role]),
    [
      ['u1', 'user'],
      ['a1', 'assistant'],
      ['t1', 'tool'],
    ],
  );
  assert.deepEqual(
    nth(read.items, 1).parts.map(part => part.kind),
    ['text', 'tool'],
  );
  assert.equal(
    Number(read.cursor),
    encoder.encode(SESSION_TEXT).length - encoder.encode('{"type":"user","uuid":"half').length,
  );
  const after = await source.messages('-home-me-app', SESSION, read.cursor);
  assert.deepEqual(after.items, []);
  assert.equal(after.cursor, read.cursor);
});

test('a local session is resumed with the claude command in the folder it worked in, and no path leads out of the folder', async () => {
  const { io, ran } = pretend({ [SESSION_FILE]: SESSION_TEXT });
  const source = new LocalSource(io, FOLDER, 'claude');
  await source.send('-home-me-app', SESSION, 'Try again', 'sonnet');
  assert.equal(ran.length, 1);
  assert.equal(nth(ran, 0).root, '/home/me/app');
  assert.deepEqual(nth(ran, 0).args.slice(0, 5), ['-p', '--resume', SESSION, '--model', 'sonnet']);
  assert.equal(nth(ran, 0).args.at(-1), 'Try again');
  await assert.rejects(source.messages('-home-me-app', '../../etc'), /no Claude Code session/);
  await assert.rejects(source.messages('..', SESSION), /no local project/);
});

test('lines of a file and the messages they hold', () => {
  assert.deepEqual(linesOf('{"a":1}\nnot json\n{"b":2'), { lines: [{ a: 1 }], used: 17 });
  assert.equal(messageOf({ type: 'user', isSidechain: true, message: { content: 'x' } }), null);
  assert.equal(messageOf({ type: 'system', message: { content: 'x' } }), null);
  assert.equal(claudeFolderOf('', '/home/me'), '/home/me/.claude');
  assert.equal(claudeFolderOf('~/work/.claude/', '/home/me'), '/home/me/work/.claude');
  assert.equal(claudeFolderOf('C:\\Users\\me\\.claude', '/x'), 'C:/Users/me/.claude');
});

test('the Compliance API: projects, their chats with the creator, and the messages read on from the last one', async () => {
  const { io, asked } = pretend(
    {},
    {
      '/v1/compliance/apps/projects': () => ({
        body: {
          data: [
            {
              id: 'proj_1',
              name: 'Planning',
              href: 'https://claude.ai/project/proj_1',
              user: { id: 'user_9' },
              updated_at: '2026-12-14T00:00:00Z',
            },
            { id: 'proj_2', name: 'Gone', deleted_at: '2026-12-01T00:00:00Z' },
          ],
          next_page: null,
        },
      }),
      '/v1/compliance/apps/chats': () => ({
        body: {
          data: [{ id: 'chat_1', name: 'Roadmap', model: 'claude-opus-5-5', updated_at: '2026-12-14T01:00:00Z' }],
          has_more: false,
        },
      }),
      '/v1/compliance/apps/chats/chat_1/messages': () => ({
        body: {
          chat_messages: [
            {
              id: 'm1',
              role: 'user',
              created_at: '2026-12-14T01:00:00Z',
              content: [{ type: 'text', text: 'Plan it' }],
            },
            { id: 'm2', role: 'assistant', content: [{ type: 'tool_use', name: 'search', input: '{"q":"x"}' }] },
          ],
          has_more: false,
        },
      }),
    },
  );
  const source = new ComplianceSource(io.ask, 'sk-ant-admin-x', 'org_1', 60_000);
  assert.equal(source.sends, false);
  assert.deepEqual(
    (await source.projects()).map(one => one.id),
    ['proj_1'],
  );
  assert.match(nth(asked, 0).address, /organization_ids%5B%5D=org_1|organization_ids\[\]=org_1/);
  assert.equal((nth(asked, 0).init?.headers as Record<string, string>).authorization, 'Bearer sk-ant-admin-x');
  const [chat] = leading(await source.threads('proj_1'), 1);
  assert.deepEqual([chat.id, chat.title, chat.state], ['chat_1', 'Roadmap', 'ended']);
  assert.match(present(asked.at(-1), 'asked.at(-1)').address, /user_ids\[\]=user_9/);
  const read = await source.messages('proj_1', 'chat_1');
  assert.deepEqual(
    read.items.map(one => one.role),
    ['user', 'assistant'],
  );
  assert.equal(read.cursor, 'm2');
  assert.deepEqual(await source.models(), []);
});

test('a refusal of Anthropic is a sentence a person can act on', async () => {
  const { io } = pretend(
    {},
    { '/v1/compliance/apps/projects': () => ({ status: 401, body: { error: { message: 'invalid x-api-key' } } }) },
  );
  await assert.rejects(
    new ComplianceSource(io.ask, 'bad', undefined, 60_000).projects(),
    /The Compliance API was refused \(401\): the key is not valid\. invalid x-api-key/,
  );
});

test('Managed Agents: agents are projects, their sessions threads, events messages, and a message is sent as an event', async () => {
  const { io, asked } = pretend(
    {},
    {
      '/v1/agents': () => ({
        body: {
          data: [
            { id: 'agent_1', name: 'Reviewer', model: 'claude-sonnet-5-5' },
            { id: 'agent_2', name: 'Old', archived_at: 'x' },
          ],
          next_page: null,
        },
      }),
      '/v1/sessions': () => ({
        body: {
          data: [
            {
              id: 'sesn_1',
              title: 'Review auth',
              status: 'running',
              agent: { id: 'agent_1' },
              updated_at: '2026-12-15T09:00:00Z',
            },
            { id: 'sesn_2', title: 'Other agent', status: 'idle', agent: { id: 'agent_3' } },
          ],
          next_page: null,
        },
      }),
      '/v1/sessions/sesn_1/events': init =>
        init?.method === 'POST'
          ? { body: { data: [] } }
          : {
              body: {
                data: [
                  { id: 'e1', type: 'user.message', content: [{ type: 'text', text: 'Review it' }] },
                  { id: 'e2', type: 'agent.thinking' },
                  { id: 'e3', type: 'agent.tool_use', name: 'bash', input: { command: 'ls' } },
                  { id: 'e4', type: 'agent.message', content: [{ type: 'text', text: 'Done' }] },
                ],
                next_page: null,
              },
            },
    },
  );
  const source = new ManagedSource(io.ask, 'sk-ant-api', false);
  assert.deepEqual(
    (await source.projects()).map(one => one.name),
    ['Reviewer'],
  );
  const threads = await source.threads('agent_1');
  assert.deepEqual(
    threads.map(one => [one.id, one.state, one.model]),
    [['sesn_1', 'running', 'claude-sonnet-5-5']],
  );
  const read = await source.messages('agent_1', 'sesn_1');
  assert.deepEqual(
    read.items.map(one => one.id),
    ['e1', 'e3', 'e4'],
  );
  assert.equal(read.cursor, 'e4');
  assert.deepEqual(
    (await source.messages('agent_1', 'sesn_1', 'e3')).items.map(one => one.id),
    ['e4'],
  );
  assert.deepEqual(await source.models('agent_1'), [{ id: 'claude-sonnet-5-5', label: 'claude-sonnet-5-5' }]);
  await source.send('agent_1', 'sesn_1', 'Go on');
  const sent = present(asked.at(-1), 'asked.at(-1)');
  assert.equal(sent.init?.method, 'POST');
  assert.deepEqual(JSON.parse(sent.init.body as string), {
    events: [{ type: 'user.message', content: [{ type: 'text', text: 'Go on' }] }],
  });
  assert.equal((sent.init.headers as Record<string, string>)['anthropic-beta'], 'managed-agents-2026-04-01');
  assert.equal(managedMessageOf({ id: 'x', type: 'session.status_idle' }), null);
});

test('server-sent events are told one by one, and what is not yet whole waits', () => {
  const told: unknown[] = [];
  const rest = eventsIn('event: x\ndata: {"type":"a"}\n\n: heartbeat\n\ndata: {"type":"b"}\n\ndata: {"ty', one =>
    told.push(one),
  );
  assert.deepEqual(told, [{ type: 'a' }, { type: 'b' }]);
  assert.equal(rest, 'data: {"ty');
});

/* a host as a call is handed one, with settings and secrets of its own */
function hostWith(
  settings: Record<string, string | boolean>,
  secrets: Record<string, string>,
  io: ToolCallIo,
  offered: Partial<ToolServiceHost['offered']> = {},
): ToolServiceHost {
  return {
    item: 'i1',
    project: 'p1',
    account: 'a1',
    secret: key => Promise.resolve(secrets[key]),
    setting: key => Promise.resolve(settings[key]),
    settingOf: () => Promise.resolve(undefined),
    kept: () => Promise.resolve(null),
    keep: () => Promise.resolve(undefined),
    forget: () => Promise.resolve(undefined),
    push: () => undefined,
    offered: { ownComputer: true, online: false, processes: true, network: true, ...offered },
    io: () => io,
  };
}

test('the source the settings choose, local read as the Compliance API where the program is not on a person\u2019s own computer', async () => {
  const { io } = pretend({});
  assert.equal((await sourceFor(hostWith({}, {}, io))).source.id, 'local');
  const elsewhere = await sourceFor(hostWith({ source: 'local' }, { complianceKey: 'k' }, io, { ownComputer: false }));
  assert.equal(elsewhere.source.id, 'compliance');
  assert.match(elsewhere.warning ?? '', /own computer/);
  await assert.rejects(sourceFor(hostWith({ source: 'managed' }, {}, io)), /No Claude API key/);
  await assert.rejects(
    sourceFor(hostWith({ source: 'compliance' }, { complianceKey: 'k' }, io, { online: true })),
    /online version/,
  );
});

test('plan usage is read with the sign-in token, and a failure is a line', async () => {
  assert.deepEqual(windowOf({ utilization: 42, resets_at: '2026-12-15T16:00:00Z' }), {
    used: 0.42,
    resets: '2026-12-15T16:00:00Z',
  });
  assert.equal(windowOf({}), undefined);
  const { io, asked } = pretend(
    {},
    {
      '/api/oauth/usage': () => ({
        body: { five_hour: { utilization: 10 }, seven_day: { utilization: 80, resets_at: 'x' } },
      }),
    },
  );
  const usage = await usageFor(hostWith({}, { usageToken: 'tok' }, io));
  assert.ok('fiveHour' in usage && usage.fiveHour?.used === 0.1 && usage.week?.used === 0.8);
  assert.equal((nth(asked, 0).init?.headers as Record<string, string>)['anthropic-beta'], 'oauth-2025-04-20');
  assert.deepEqual(await usageFor(hostWith({}, {}, io)), {
    unread: 'Usage cannot be read: no claude.ai sign-in token is set.',
  });
  const failing = pretend({}).io;
  assert.deepEqual(await usageFor(hostWith({}, { usageToken: 'tok' }, failing)), { unread: 'Usage cannot be read.' });
});
