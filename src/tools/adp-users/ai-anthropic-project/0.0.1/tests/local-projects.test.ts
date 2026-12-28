/* What a person sees of real Claude Code data (etalii.adp spec 119, as Peter found it on his own computer on
   2026-12-15): a project's threads spread over its folder, its git worktrees and spellings that differ in case; the
   threads of a Claude project started by wakes in whichever folder they ran; the envelopes around user messages; and
   the coordinator's thread, made of the notes it sent. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolCallIo, ToolListed } from '../../../../../core/platform/service/tool-service';
import { envelopeOf, titleFrom, unwrap } from '../service/calls/envelopes';
import { COORDINATOR } from '../service/calls/local';
import { LocalSource } from '../service/calls/local-source';
import { leading, nth, present } from '../../../../../core/platform/present';

const encoder = new TextEncoder();
const line = (value: object): string => JSON.stringify(value) + '\n';
const ROOT = '/home/me/.claude';
const CHAN = 'chan_01ABCdef';

/* a pretend computer of files by their paths, each with the time it changed */
function computer(files: Record<string, { text: string; changed?: number }>): ToolCallIo {
  return {
    home: '/home/me',
    files: {
      read: path => {
        if (!(path in files)) {
          return Promise.reject(new Error(`no ${path}`));
        }
        return Promise.resolve(encoder.encode(present(files[path], 'files[path]').text));
      },
      readFrom: (path, at, length) =>
        Promise.resolve(
          encoder.encode(files[path]?.text ?? '').slice(at, length === undefined ? undefined : at + length),
        ),
      list: folder => {
        const names = new Map<string, ToolListed>();
        for (const [path, file] of Object.entries(files)) {
          if (!path.startsWith(folder + '/')) {
            continue;
          }
          const [name, ...rest] = leading(path.slice(folder.length + 1).split('/'), 1);
          names.set(name, {
            name,
            folder: rest.length > 0,
            size: encoder.encode(file.text).length,
            changed: file.changed ?? 1_000,
          });
        }
        if (!names.size) {
          return Promise.reject(new Error(`no ${folder}`));
        }
        return Promise.resolve([...names.values()]);
      },
      watch: () => () => undefined,
    },
    run: () => Promise.resolve({ code: 0, out: '', err: '' }),
    start: () =>
      Promise.resolve({
        pid: 0,
        stop: () => {
          /* not needed here */
        },
      }),
    locate: () => Promise.resolve(undefined),
    connect: () => {
      return Promise.reject(new Error('no program speaks here'));
    },
    call: () => Promise.reject(new Error('it calls no address of a person')),
    open: () => Promise.reject(new Error('it opens no connection')),
    ask: () => Promise.resolve(new Response('', { status: 404 })),
  };
}

const user = (uuid: string, content: string, extra: object = {}) =>
  line({
    type: 'user',
    uuid,
    cwd: '/home/me/adp',
    timestamp: '2026-12-15T10:00:00Z',
    message: { role: 'user', content },
    ...extra,
  });
const said = (uuid: string, text: string) =>
  line({
    type: 'assistant',
    uuid,
    message: { role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text }] },
  });

const WAKE = (author: string, text: string) =>
  `<wake reason="mention" current-time="2026-12-15T10:00:00Z">\n  <project id="${CHAN}" type="project">\n    <thread ts="cmsg_A">\n      <message trigger="true" from="human" trust="principal" author="${author}" id="cmsg_C">${text}</message>\n    </thread>\n  </project>\n</wake>`;
const RELAY = (at: string, cited: string, note: string) =>
  `<coordinator-relay>\n<relay from="coordinator" session="session_01X" current-time="${at}">\n  <cited id="cmsg_1" author="user" name="Peter" at="${at}" where="timeline">${cited}</cited>\n  <note>${note}</note>\n</relay>\n</coordinator-relay>`;

test('the envelopes Claude Code wraps around a user message read as what they say, and a person’s own XML stays', () => {
  assert.equal(envelopeOf('<svg width="1"/> is my picture'), undefined);
  assert.deepEqual(unwrap('<svg width="1"/> is my picture').parts, [
    { kind: 'text', text: '<svg width="1"/> is my picture' },
  ]);
  const wake = unwrap(WAKE('Peter', 'Fix the &lt;login&gt; page'));
  assert.equal(wake.from, 'Peter');
  assert.deepEqual(wake.parts, [{ kind: 'text', text: 'Fix the <login> page' }]);
  const command = unwrap(
    '<command-message>compact is running</command-message>\n<command-name>/compact</command-name>\n<command-args>keep the plan</command-args>',
  );
  assert.deepEqual(command.parts, [{ kind: 'text', text: '`/compact keep the plan`' }]);
  const output = unwrap('<local-command-stdout>Compacted</local-command-stdout>');
  assert.deepEqual(output.parts, [{ kind: 'tool', name: 'Command output', input: '', result: 'Compacted' }]);
  const notification = unwrap(
    '<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n<summary>Build finished</summary>\n</task-notification>',
  );
  assert.equal(notification.from, 'Notification');
  assert.deepEqual(notification.parts, [{ kind: 'tool', name: 'Notification', input: '', result: 'Build finished' }]);
  assert.deepEqual(unwrap('<system-reminder>for Claude alone</system-reminder>').parts, []);
  assert.deepEqual(unwrap('Hello<system-reminder>hidden</system-reminder>').parts, [{ kind: 'text', text: 'Hello' }]);
  const relay = unwrap(RELAY('2026-12-15T11:00:00Z', 'Make it blue', 'Peter wants it blue.'));
  assert.equal(relay.from, 'Coordinator');
  assert.equal(relay.relays.length, 1);
  assert.match(nth(relay.relays, 0).text, /\*\*Peter\*\* wrote:\n\n> Make it blue\n\nPeter wants it blue\./);
  const event = unwrap(
    '<wake reason="external-event"><event source="github" kind="pull_request.closed"><!-- harness --> {"outcome":"merged"}</event></wake>',
  );
  assert.equal(event.from, 'Notification');
  assert.match((event.parts[0] as { result: string }).result, /^github: pull_request\.closed\n\{"outcome":"merged"\}$/);
  assert.equal(titleFrom(WAKE('Peter', 'Fix the\n  login page')), 'Fix the login page');
  assert.equal(titleFrom('<task-notification><summary>x</summary></task-notification>'), undefined);
});

test('a project of folders holds its worktrees and spellings that differ in case, each session once', async () => {
  const io = computer({
    [`${ROOT}/projects/-home-me-adp/s1.jsonl`]: { text: user('u1', 'First') + said('a1', 'ok') },
    [`${ROOT}/projects/-home-me-adp--claude-worktrees-quick-fix/s2.jsonl`]: {
      text: line({
        type: 'user',
        uuid: 'u2',
        cwd: '/home/me/adp/.claude/worktrees/quick-fix',
        message: { role: 'user', content: 'In a worktree' },
      }),
    },
    [`${ROOT}/projects/-home-me-ADP/s3.jsonl`]: { text: user('u3', 'Another spelling') },
    /* the same session, copied when its folder was renamed */
    [`${ROOT}/projects/-home-me-adp-old/s1.jsonl`]: { text: user('u1', 'First'), changed: 10 },
    [`${ROOT}/projects/-home-me-adp/s1/subagents/x.jsonl`]: { text: user('x', 'a subagent') },
  });
  const source = new LocalSource(io, ROOT, 'claude');
  const projects = await source.projects();
  const adp = projects.find(one => one.id.toLowerCase() === '-home-me-adp');
  assert.ok(adp);
  assert.equal(adp.name, '/home/me/adp');
  assert.ok(!projects.some(one => one.id.includes('worktrees')));
  assert.ok(!projects.some(one => one.id === '-home-me-adp-old'), 'a project whose sessions are all copies elsewhere');
  const threads = await source.threads(adp.id);
  assert.deepEqual(threads.map(one => one.id).sort(), ['s1', 's2', 's3']);
  /* a document that names a worktree's folder, or another spelling, still finds the project */
  assert.equal((await source.threads('-home-me-ADP')).length, 3);
  assert.equal((await source.messages('-home-me-adp', 's2')).items.length, 1);
});

test('the threads of a Claude project are the sessions its wakes started, with its coordinator’s thread of notes', async () => {
  const io = computer({
    [`${ROOT}/projects/-home-me-adp/t1.jsonl`]: {
      text:
        user('w1', WAKE('Peter', 'Build the viewer')) +
        said('a1', 'On it') +
        user('r1', RELAY('2026-12-15T11:00:00Z', 'Also add tests', 'Peter asks for tests.')) +
        user('n1', '<task-notification><summary>Tests passed</summary></task-notification>') +
        line({ type: 'custom-title', customTitle: 'Old title' }) +
        line({ type: 'custom-title', customTitle: 'Build the Claude viewer' }),
      changed: 3_000,
    },
    [`${ROOT}/projects/-home-me-site/t2.jsonl`]: {
      text:
        user('w2', WAKE('Peter', 'Fix the\nsite')) +
        user('r2', RELAY('2026-12-15T09:00:00Z', 'Publish it', 'Peter wants it published.')),
      changed: 2_000,
    },
    [`${ROOT}/projects/-home-me-adp/t3.jsonl`]: { text: user('u3', 'Typed by hand') },
  });
  const source = new LocalSource(io, ROOT, 'claude');
  const projects = await source.projects();
  const chan = projects.find(one => one.id === CHAN);
  assert.ok(chan, 'the Claude project is listed');
  const threads = await source.threads(CHAN);
  assert.deepEqual(threads.map(one => [one.id, one.title]).sort(), [
    [COORDINATOR, 'Coordinator'],
    ['t1', 'Build the Claude viewer'],
    ['t2', 'Fix the site'],
  ]);
  const read = await source.messages(CHAN, 't1');
  assert.deepEqual(
    read.items.map(one => [one.role, one.from ?? '']),
    [
      ['user', 'Peter'],
      ['assistant', ''],
      ['user', 'Coordinator'],
      ['tool', 'Notification'],
    ],
  );
  assert.ok(
    read.items.every(one => one.parts.every(part => !/<\/?(wake|relay|task-notification)/.test(JSON.stringify(part)))),
  );
  const coordinator = await source.messages(CHAN, COORDINATOR);
  assert.deepEqual(
    coordinator.items.map(one => one.at),
    ['2026-12-15T09:00:00Z', '2026-12-15T11:00:00Z'],
  );
  assert.ok(coordinator.items.every(one => one.from === 'Coordinator'));
  assert.match((nth(coordinator.items, 0).parts[0] as { text: string }).text, /Publish it[\s\S]*_To: Fix the site_/);
  assert.deepEqual((await source.messages(CHAN, COORDINATOR, coordinator.cursor)).items, []);
  await assert.rejects(source.send(CHAN, COORDINATOR, 'Hello'), /runs at claude\.ai/);
});

test('a large session is known by its start and its end, never read whole to list it', async () => {
  const filler = said('f', 'x'.repeat(1000));
  const text =
    user('w1', WAKE('Peter', 'A long one')) +
    filler.repeat(800) +
    line({ type: 'ai-title', aiTitle: 'A long session' }) +
    said('z', 'done');
  const io = computer({ [`${ROOT}/projects/-home-me-adp/big.jsonl`]: { text } });
  let whole = 0;
  const counted: ToolCallIo = {
    ...io,
    files: {
      ...io.files,
      read: path => {
        whole++;
        return io.files.read(path);
      },
    },
  };
  const source = new LocalSource(counted, ROOT, 'claude');
  const [thread] = leading(await source.threads('-home-me-adp'), 1);
  assert.equal(thread.title, 'A long session');
  assert.equal(thread.model, 'claude-opus-5-5');
  assert.equal(whole, 0);
  assert.ok((await source.projects()).some(one => one.id === CHAN));
});
