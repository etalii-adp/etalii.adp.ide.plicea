/* What the Claude Project Viewer keeps and follows (etalii.adp spec 119, T029, SC-003): two viewers of one item share
   one watch; a session file that grew is read on from where it was read last, and what was kept before is kept with
   it; and a change to a session reaches the page well within 10 seconds, for local Claude Code projects and for
   Managed Agents. */
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { calls, keptOf, stopWatching } from '../service/calls/calls';
import { FIXTURES, fixtureIo, type Answers } from './fixture-io';
import { present } from '../../../../../core/platform/present';

const SESSION = '11111111-aaaa-4bbb-8ccc-000000000001';
const PROJECT = '-home-me-shop';
const folders: string[] = [];
after(() => {
  stopWatching();
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/* a copy of the fixtures' Claude Code folder that a test may change */
function claudeCopy(): string {
  const folder = mkdtempSync(join(tmpdir(), 'claude-viewer-'));
  folders.push(folder);
  cpSync(`${FIXTURES}/claude`, folder, { recursive: true });
  return folder;
}

/* a host as a call is handed one, keeping what it is told to keep in memory and telling what it pushes */
function hostOf(io: ToolCallIo, settings: Record<string, string | boolean>, secrets: Record<string, string> = {}) {
  const kept = new Map<string, string>();
  const pushed: Array<{ topic: string; body: unknown }> = [];
  const host: ToolServiceHost = {
    item: 'item-1',
    project: 'p1',
    account: `account-${Math.random()}`,
    secret: key => Promise.resolve(secrets[key]),
    setting: key => Promise.resolve(settings[key]),
    settingOf: () => Promise.resolve(undefined),
    kept: name => Promise.resolve(kept.get(name) ?? null),
    keep: (name, text) => {
      kept.set(name, text);
      return Promise.resolve();
    },
    forget: name => {
      kept.delete(name);
      return Promise.resolve();
    },
    push: (topic, body) => pushed.push({ topic, body }),
    offered: { ownComputer: true, online: false, processes: true, network: true },
    io: () => io,
  };
  return { host, kept, pushed };
}

/* waits until `seen` answers true, or the time is up */
async function until(seen: () => boolean, ms: number): Promise<number> {
  const start = Date.now();
  while (!seen()) {
    if (Date.now() - start > ms) {
      throw new Error(`not seen within ${ms} ms`);
    }
    await new Promise(done => setTimeout(done, 25));
  }
  return Date.now() - start;
}

test('two viewers of one item share one watch, which is let go once', async () => {
  const io = fixtureIo();
  let watches = 0;
  let stops = 0;
  const counted: ToolCallIo = {
    ...io,
    files: {
      ...io.files,
      watch: () => {
        watches++;
        return () => void stops++;
      },
    },
  };
  const { host } = hostOf(counted, { source: 'local', claudeFolder: claudeCopy() });
  await present(calls.watch, 'calls.watch').run({ project: PROJECT, chosen: SESSION }, host);
  /* a project watches its folders and the folder of projects, as a worktree's folder may come */
  await new Promise(done => setTimeout(done, 100));
  const one = watches;
  assert.ok(one >= 1);
  await present(calls.watch, 'calls.watch').run({ project: PROJECT, chosen: SESSION }, host);
  await new Promise(done => setTimeout(done, 100));
  assert.equal(watches, one);
  assert.deepEqual(await present(calls.unwatch, 'calls.unwatch').run({ project: PROJECT }, host), { stopped: true });
  assert.equal(stops, one);
  assert.deepEqual(await present(calls.unwatch, 'calls.unwatch').run({ project: PROJECT }, host), { stopped: false });
});

test('a session file that grew is read on from where it was read last, and kept with what was kept before', async () => {
  const folder = claudeCopy();
  const io = fixtureIo();
  const from: number[] = [];
  const told: ToolCallIo = {
    ...io,
    files: {
      ...io.files,
      readFrom: (path, at) => {
        from.push(at);
        return io.files.readFrom(path, at);
      },
    },
  };
  const { host } = hostOf(told, { source: 'local', claudeFolder: folder });
  const first = (await present(calls.messages, 'calls.messages').run({ project: PROJECT, thread: SESSION }, host)) as {
    items: Array<{ id: string }>;
  };
  assert.equal(first.items.length, 4);
  const file = `${folder}/projects/${PROJECT}/${SESSION}.jsonl`;
  const size = readFileSync(file).length;
  appendFileSync(
    file,
    JSON.stringify({ type: 'user', uuid: 'a5', message: { role: 'user', content: 'Thanks, add a test too' } }) + '\n',
  );
  const again = (await present(calls.messages, 'calls.messages').run({ project: PROJECT, thread: SESSION }, host)) as {
    items: Array<{ id: string }>;
  };
  assert.deepEqual(from, [0, size]);
  assert.deepEqual(
    again.items.map(one => one.id),
    ['a1', 'a2', 'a3', 'a4', 'a5'],
  );
  const kept = await keptOf(host, 'local', PROJECT);
  assert.equal(kept.messages[SESSION]?.read, String(readFileSync(file).length));
  /* a page that read on from its own place gets only what is new */
  const fresh = (await present(calls.messages, 'calls.messages').run(
    { project: PROJECT, thread: SESSION, after: String(size) },
    host,
  )) as {
    items: Array<{ id: string }>;
    fresh: boolean;
  };
  assert.deepEqual(
    fresh.items.map(one => one.id),
    ['a5'],
  );
  assert.equal(fresh.fresh, true);
});

test('a local session that changes reaches the page within 10 seconds', async () => {
  const folder = claudeCopy();
  const { host, pushed } = hostOf(fixtureIo(), { source: 'local', claudeFolder: folder });
  await present(calls.watch, 'calls.watch').run({ project: PROJECT, chosen: SESSION }, host);
  appendFileSync(
    `${folder}/projects/${PROJECT}/${SESSION}.jsonl`,
    JSON.stringify({ type: 'user', uuid: 'a6', message: { role: 'user', content: 'One more' } }) + '\n',
  );
  const took = await until(
    () => pushed.some(one => (one.body as { what?: string }).what === `messages:${SESSION}`),
    10_000,
  );
  assert.ok(took < 10_000);
  await present(calls.unwatch, 'calls.unwatch').run({ project: PROJECT }, host);
});

test('a Managed Agents session that tells of a change reaches the page within 10 seconds', async () => {
  const answers = JSON.parse(readFileSync(`${FIXTURES}/managed.json`, 'utf8')) as Answers;
  const stream = readFileSync(`${FIXTURES}/managed-stream.txt`, 'utf8');
  const { host, pushed } = hostOf(fixtureIo(answers, stream), { source: 'managed' }, { apiKey: 'sk-ant-test' });
  await present(calls.watch, 'calls.watch').run({ project: 'agent_01', chosen: 'sesn_01' }, host);
  const took = await until(
    () => pushed.some(one => (one.body as { what?: string }).what === 'messages:sesn_01'),
    10_000,
  );
  assert.ok(took < 10_000);
  await present(calls.unwatch, 'calls.unwatch').run({ project: 'agent_01' }, host);
});
