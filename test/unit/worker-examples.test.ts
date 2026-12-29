/* The worker's start on the examples (etalii.adp spec 109, T025, T027, T028, contracts/backends.md): the example
   archive is written into the worker's file system, the program's own service runs on it with the example parts, and
   a page is signed in as the examples' person without signing in. Atlas opens with the history the archive holds,
   what is not committed yet shows as changed, the environment and the run button are the example environment's, the
   agent answers from what the program reads, a file system that holds the examples already keeps what was done in
   it, and Start Over writes them again. A worker that starts on nothing has a workspace without a project. Node's
   file system stands in for the browser's here, as in clone-online. */
// tag: real git
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { parse, stringify } from 'yaml';
import type { Online } from '../../src/core/client/worker/online';
import { parts } from '../../src/core/service/example/gen/parts';
import { noFaults } from '../../src/core/service/backends/loopback/pair';
import { REPOSITORY } from '../../src/core/service/examples-history';
import { Unreachable } from '../../src/core/storage';
import { Agent, Author } from '../../src/core/storage/gen/adp/storage/v1/agent_pb';
import { Catalogue } from '../../src/core/storage/gen/adp/storage/v1/catalogue_pb';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { Identity } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { RunScope, RunState, Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { exampleArchive, pageOf, PERSON, workerOn } from './example-server';
import { hierarchy, refused, wait } from './support';

let into: string;
let archive: Uint8Array;
let fetches = 0;
const made: Online[] = [];
/* every page is closed at the end as well: a test that fails before it closes its pages leaves their ports open,
   which keep the file's process from ending */
const pages: Array<ReturnType<typeof pageOf>> = [];
const pageOn = (...given: Parameters<typeof pageOf>): ReturnType<typeof pageOf> => {
  const one = pageOf(...given);
  let open = true;
  const close = one.close;
  const kept = {
    ...one,
    close: () => {
      if (open) {
        open = false;
        close();
      }
    },
  };
  pages.push(kept);
  return kept;
};
const worker = (folder: string, start: 'examples' | 'nothing'): Online => {
  const shown = workerOn(folder, start, {
    archive: () => {
      fetches++;
      return Promise.resolve(archive);
    },
  });
  made.push(shown);
  return shown;
};

async function atlasOf(page: ReturnType<typeof pageOf>) {
  const projects = await page.wire.call(Projects.method.read, {});
  const atlas = projects.projects.find(project => project.id === projects.lastOpenedId);
  assert.ok(atlas, 'a project opens');
  await page.wire.call(Projects.method.open, { projectId: atlas.id });
  return atlas;
}

before(async () => {
  into = await mkdtemp(join(tmpdir(), 'worker-examples-'));
  archive = await exampleArchive();
});
after(async () => {
  for (const one of pages) {
    one.close();
  }
  for (const shown of made) {
    await shown.close();
  }
  await rm(into, { recursive: true, force: true });
});

test('a page opens Atlas as the examples’ person, with the history, the environment and the agent of the examples', async () => {
  const shown = worker(join(into, 'one'), 'examples');
  const page = pageOn(shown);
  /* nobody signed in, and the page is the examples' person */
  const me = await page.wire.call(Identity.method.read, {});
  assert.equal(me.user?.name, PERSON.name);
  const atlas = await atlasOf(page);
  assert.match(atlas.name, /Atlas/);
  /* what the person sets of how a collaboration connects is kept with their other settings, for every page of theirs */
  const set = {
    theme: 'dark',
    collaborate: { relays: ['wss://relay.example.org', 'wss://other.example.org'], stun: [] },
  };
  await page.wire.call(Identity.method.setSettings, { settings: set });
  const second = pageOn(shown);
  const kept = (await second.wire.call(Identity.method.read, {})).settings;
  second.close();
  assert.deepEqual([kept?.theme, kept?.collaborate?.relays], ['dark', set.collaborate.relays]);
  await page.wire.call(Identity.method.setSettings, { settings: {} });
  assert.equal((await page.wire.call(Identity.method.read, {})).settings?.collaborate, undefined);
  assert.deepEqual(page.states.at(-1), { state: 'ready', outcome: 'examples', record: {} });
  assert.equal(fetches, 1);
  const solution = await hierarchy(page.wire, atlas.id);
  assert.ok(solution.items.length > 10);

  /* the history is the one examples/history.yaml tells, ahead of and behind its remote */
  const log = await page.wire.call(Git.method.log, { projectId: atlas.id });
  assert.equal(nth(log.commits, 0).message, 'Add dedupe step to the meter readings pipeline');
  assert.equal(nth(log.commits, 0).author, PERSON.name);
  const state = await page.wire.call(Git.method.read, { projectId: atlas.id });
  assert.equal(state.roots[0]?.branch, 'develop');
  assert.equal(state.roots[0].ahead, 1);
  assert.equal(state.roots[0].behind, 3);
  assert.ok(state.items.length > 0, 'what is not committed yet shows as changed');

  /* the environment: what there is, what the run button starts, and starting it */
  const status = await page.wire.call(Status.method.read, { projectId: atlas.id });
  assert.deepEqual(
    status.environments.map(one => [one.name, one.healthy, one.note]),
    parts.environments.map(one => [one.name, one.healthy, one.note]),
  );
  const target = solution.items.find(item => item.id === status.defaultRunId);
  assert.equal(target?.name, parts.defaultRun);
  assert.deepEqual(status.runs, []);
  /* what the environment finds wrong shows in the Problems, each on the item it names */
  assert.deepEqual(
    status.problems.map(problem => [problem.message, solution.items.find(item => item.id === problem.itemId)?.name]),
    parts.problems.map(problem => [problem.message, problem.item]),
  );
  await page.wire.call(Status.method.run, {
    projectId: atlas.id,
    itemId: target.id,
    scope: RunScope.TARGET,
  });
  const ran = await page.wire.call(Status.method.read, { projectId: atlas.id });
  assert.deepEqual(
    ran.runs.map(run => [run.itemId, run.label, run.environment, run.state]),
    [[target.id, parts.defaultRun, parts.environment, RunState.RUNNING]],
  );
  const no = await refused(page.wire.call(Status.method.run, { projectId: atlas.id, itemId: 'nothing' }));
  assert.match(no.message, /not in this project/);

  /* the agent: the conversations that are over, and an answer from what the program reads */
  const agent = await page.wire.call(Agent.method.read, { projectId: atlas.id });
  assert.deepEqual(
    agent.conversations.map(one => one.title),
    parts.conversations.map(one => one.title),
  );
  const over = await page.wire.call(Agent.method.readConversation, {
    projectId: atlas.id,
    conversationId: nth(agent.conversations, 0).id,
  });
  assert.equal(over.messages.length, nth(parts.conversations, 0).messages.length);
  const names = new Map(solution.items.map(item => [item.id, item.name]));
  assert.deepEqual(
    nth(over.messages, 1).itemIds.map(id => names.get(id)),
    nth(nth(parts.conversations, 0).messages, 1).items,
  );
  const asked = await page.wire.call(Agent.method.ask, { projectId: atlas.id, text: 'What changed in git?' });
  let answered = await page.wire.call(Agent.method.readConversation, {
    projectId: atlas.id,
    conversationId: asked.conversationId,
  });
  for (let i = 0; i < 50 && answered.messages.length < 2; i++) {
    await wait(20);
    answered = await page.wire.call(Agent.method.readConversation, {
      projectId: atlas.id,
      conversationId: asked.conversationId,
    });
  }
  assert.equal(answered.messages[1]?.author, Author.AGENT);
  assert.match(answered.messages[1].text, /develop/);

  /* signed out in this page, a call is refused until somebody signs in; another page is the person again */
  await page.signOut();
  await refused(page.wire.call(Projects.method.read, {}));
  const other = pageOn(shown);
  assert.equal((await other.wire.call(Identity.method.read, {})).user?.name, PERSON.name);
  page.close();
  other.close();
  await wait(10);
});

test('a file system that holds the examples keeps what was done in it, and Start Over writes them again', async () => {
  const folder = join(into, 'two');
  const first = worker(folder, 'examples');
  const page = pageOn(first);
  const atlas = await atlasOf(page);
  const solution = await hierarchy(page.wire, atlas.id);
  const item = present(
    solution.items.find(found => found.name === parts.defaultRun),
    'the one asked of solution.items',
  );
  await page.wire.call(Solution.method.rename, { projectId: atlas.id, itemId: item.id, name: 'Deploy elsewhere' });
  page.close();
  await first.close();
  const fetched = fetches;

  /* a later worker on the same files, as the browser's database gives them at a later visit */
  const second = worker(folder, 'examples');
  const later = pageOn(second);
  const again = await atlasOf(later);
  const kept = await hierarchy(later.wire, again.id);
  assert.ok(kept.items.some(found => found.name === 'Deploy elsewhere'));
  assert.equal(fetches, fetched, 'the archive is not asked for again');

  later.control.postMessage({ startOver: true });
  for (let i = 0; i < 400 && fetches === fetched; i++) {
    await wait(25);
  }
  assert.equal(fetches, fetched + 1);
  for (let i = 0; i < 400 && later.states.at(-1)?.state !== 'ready'; i++) {
    await wait(25);
  }
  later.close();
  const fresh = pageOn(second);
  const anew = await atlasOf(fresh);
  const written = await hierarchy(fresh.wire, anew.id);
  assert.ok(written.items.some(found => found.name === parts.defaultRun));
  assert.ok(!written.items.some(found => found.name === 'Deploy elsewhere'));
  fresh.close();
  await wait(10);
});

test('on the examples a kind that keeps a document opens in its own tool, which reads its file and whose change is kept', async () => {
  const shown = worker(join(into, 'own'), 'examples');
  const page = pageOn(shown);
  const atlas = await atlasOf(page);
  const { items } = await hierarchy(page.wire, atlas.id);
  const kinds = new Map((await page.wire.call(Catalogue.method.read, {})).kinds.map(kind => [kind.name, kind]));
  /* a form, which the program shows as text where the files are a person's own */
  const source = items.find(item => item.name === 'SCADA telemetry');
  assert.ok(source);
  assert.equal(kinds.get(source.kind)?.tool, 'form');
  const read = () => page.wire.call(Content.method.read, { projectId: atlas.id, itemId: source.id });
  const first = await read();
  assert.equal(first.readOnly, false);
  const form = parse(first.text) as { sections: unknown[] };
  assert.ok(form.sections.length > 0);
  await page.wire.call(Content.method.write, {
    projectId: atlas.id,
    itemId: source.id,
    baseVersion: first.version,
    text: stringify({ sections: form.sections.slice(0, 1) }),
  });
  assert.equal((parse((await read()).text) as { sections: unknown[] }).sections.length, 1);
  await wait(300);
  const state = await page.wire.call(Git.method.read, { projectId: atlas.id });
  assert.ok(
    state.items.some(item => item.itemId === source.id),
    'the changed form shows as changed',
  );
  /* and a kind the program shows from its text, read-only, is its tool's to change here */
  const pipeline = items.find(item => kinds.get(item.kind)?.tool === 'flow');
  assert.ok(pipeline);
  const drawn = await page.wire.call(Content.method.read, { projectId: atlas.id, itemId: pipeline.id });
  assert.equal(drawn.notWritten, '');
  const flow = JSON.parse(drawn.text) as { nodes: unknown[] };
  await page.wire.call(Content.method.write, {
    projectId: atlas.id,
    itemId: pipeline.id,
    baseVersion: drawn.version,
    text: JSON.stringify({ ...flow, nodes: flow.nodes.slice(1) }),
  });
  const after = await page.wire.call(Content.method.read, { projectId: atlas.id, itemId: pipeline.id });
  assert.equal((JSON.parse(after.text) as { nodes: unknown[] }).nodes.length, flow.nodes.length - 1);
  page.close();
  await wait(10);
});

test('a worker that starts on nothing has a workspace without a project, and no agent or environment', async () => {
  const shown = worker(join(into, 'three'), 'nothing');
  const page = pageOn(shown);
  assert.equal((await page.wire.call(Identity.method.read, {})).user?.name, PERSON.name);
  const projects = await page.wire.call(Projects.method.read, {});
  assert.deepEqual(projects.projects, []);
  assert.deepEqual(page.states.at(-1), { state: 'ready', outcome: 'nothing', record: {} });
  assert.equal(fs.existsSync(join(into, 'three', REPOSITORY)), false);
  page.close();
  await wait(10);
});

test('with the loopback’s faults around its connection, a lost question and a lost answer are said, and a cut is got over', async () => {
  const shown = worker(join(into, 'four'), 'nothing');
  const faults = noFaults();
  /* an answer that comes may take its time, on a computer that is busy with other tests as well; only one that is lost
     is waited for shortly */
  const page = pageOn(shown, faults, { limitMs: 10_000 });
  const name = async (limitMs = 10_000): Promise<string | undefined> =>
    (await page.wire.call(Identity.method.read, {}, { limitMs })).user?.name;
  assert.equal(await name(), PERSON.name);
  /* a question that is lost, and an answer that is lost, are a storage that does not answer; asked again, it does */
  faults.loseRequests = 1;
  await assert.rejects(name(300), Unreachable);
  assert.equal(faults.loseRequests, 0);
  assert.equal(await name(), PERSON.name);
  faults.loseAnswers = 1;
  await assert.rejects(name(300), Unreachable);
  assert.equal(faults.loseAnswers, 0);
  assert.equal(await name(), PERSON.name);
  faults.cut();
  assert.equal(await name(), PERSON.name, 'a new connection is asked of the worker');
  page.close();
  await wait(10);
});
