/* The worker's start on the examples (etalii.adp spec 109, T025, T027, T028, contracts/backends.md): the example
   archive is written into the worker's file system, the program's own service runs on it with the example parts, and
   a page is signed in as the examples' person without signing in. Atlas opens with the history the archive holds,
   what is not committed yet shows as changed, the environment and the run button are the example environment's, the
   agent answers from what the program reads, a file system that holds the examples already keeps what was done in
   it, and Start Over writes them again. A worker that starts on nothing has a workspace without a project. Node's
   file system stands in for the browser's here, as in clone-showcase. */
// tag: real git
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import http from 'isomorphic-git/http/node';
// @ts-expect-error a script of the build, without types
import { ownFiles } from '../../own-files.mjs';
import { memoryFs } from '../../src/client/worker/memory-fs';
import { showcase, type CloneState, type Showcase } from '../../src/client/worker/showcase';
import { browserGit } from '../../src/git/browser';
import type { RunnerFs } from '../../src/git/browser/file-system';
import { useGit } from '../../src/git/port';
import { checked } from '../../src/git/program/answers';
import { parts } from '../../src/service/backends/_example/gen/parts';
import { listed } from '../../src/service/backends/_example/gen/projects';
import { isAnswer } from '../../src/service/backends/loopback';
import { faulty, noFaults, type Faults } from '../../src/service/backends/loopback/pair';
import { Wire } from '../../src/service/backends/common/wire/client';
import { portSocket, type PortSocket } from '../../src/service/backends/worker/port-socket';
import { pack } from '../../src/service/examples-archive';
import { makeExamples, readHistory, REMOTES, REPOSITORY } from '../../src/service/examples-history';
import { exampleAgent } from '../../src/service/workspace/example/agent';
import { exampleEnvironment } from '../../src/service/workspace/example/environment';
import { Agent, Author } from '../../src/storage/gen/adp/storage/v1/agent_pb';
import { Git } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { Identity } from '../../src/storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/storage/gen/adp/storage/v1/solution_pb';
import { RunScope, RunState, Status } from '../../src/storage/gen/adp/storage/v1/status_pb';
import { Unreachable } from '../../src/storage';
import { installLocks } from './locks';
import { hierarchy, refused, wait } from './support';

process.env.TZ = 'UTC';
installLocks();
const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const PATIENT = { limitMs: 60_000, retryMs: [5, 5, 5], pingMs: 0 };
const PERSON = listed.person;
let into: string;
let archive: Uint8Array;
let fetches = 0;
const made: Showcase[] = [];

/* the archive the build writes, made here as the build makes it */
async function archived(): Promise<Uint8Array> {
  const schema = JSON.parse(await readFile('examples/history.schema.json', 'utf8')) as object;
  const history = readHistory(await readFile('examples/history.yaml', 'utf8'), schema);
  const files = new Map<string, Uint8Array>();
  for (const path of (await ownFiles('examples')) as string[])
    files.set(path, new Uint8Array(await readFile(join('examples', path))));
  const memory = memoryFs() as unknown as RunnerFs;
  await makeExamples(memory, history, files);
  return pack(memory, [REPOSITORY, REMOTES]);
}

/* a worker's showcase on a folder of this computer: what the archive writes at the root of the worker's file system
   is written under that folder */
function worker(folder: string, start: 'examples' | 'nothing'): Showcase {
  const under = (path: string): string => (path.startsWith(folder) ? path : join(folder, path));
  const files = {
    ...fs,
    promises: {
      ...fs.promises,
      mkdir: (path: string, options?: fs.MakeDirectoryOptions) => fs.promises.mkdir(under(path), options),
      writeFile: (path: string, data: Uint8Array) => fs.promises.writeFile(under(path), data),
    },
  } as unknown as typeof fs;
  const browser = browserGit({ fs, http, address: ADDRESS, through: '', identity: PERSON });
  useGit(checked(browser));
  const words = { ...parts, answerMs: 0 };
  const shown = showcase({
    fs: files,
    http,
    address: ADDRESS,
    through: '',
    git: browser,
    dir: join(folder, REPOSITORY),
    settings: join(folder, 'settings'),
    opens: 'examples/atlas-platform',
    examples: ['examples/smart-charging-strategy'],
    commit: '',
    userPortal: '../',
    start,
    person: PERSON,
    passwordCost: 1024,
    ...(start === 'examples'
      ? {
          archive: async () => (fetches++, archive),
          beside: [join(folder, REMOTES)],
          parts: { environment: exampleEnvironment(words), agent: exampleAgent(words) },
        }
      : {}),
  });
  made.push(shown);
  return shown;
}

/* a page of the worker: it signs in with what the worker tells its connection, as the page of the examples does */
function pageOf(of: Showcase, faults?: Faults) {
  const { port1: control, port2 } = new MessageChannel();
  const states: CloneState[] = [];
  control.onmessage = event => states.push(event.data as CloneState);
  control.start();
  of.serve(port2);
  let socket: PortSocket | undefined;
  let signedOut = false;
  const wire = new Wire(
    'clone',
    () => {
      const { port1, port2: theirs } = new MessageChannel();
      control.postMessage({ connect: theirs }, [theirs]);
      socket = portSocket(port1);
      return faults ? faulty(socket, faults, isAnswer) : socket;
    },
    { ...(faults ? { ...PATIENT, limitMs: 300 } : PATIENT), session: () => (signedOut ? '' : (socket?.session ?? '')) },
  );
  return {
    wire,
    states,
    control,
    signOut: async () => {
      await wire.call(Identity.method.signOut, {});
      signedOut = true;
    },
    close: () => (wire.close(), control.close()),
  };
}
async function atlasOf(page: ReturnType<typeof pageOf>) {
  const projects = await page.wire.call(Projects.method.read, {});
  const atlas = projects.projects.find(project => project.id === projects.lastOpenedId);
  assert.ok(atlas, 'a project opens');
  await page.wire.call(Projects.method.open, { projectId: atlas.id });
  return atlas;
}

before(async () => {
  into = await mkdtemp(join(tmpdir(), 'worker-examples-'));
  archive = await archived();
});
after(async () => {
  for (const shown of made) await shown.close();
  await rm(into, { recursive: true, force: true });
});

test('a page opens Atlas as the examples’ person, with the history, the environment and the agent of the examples', async () => {
  const shown = worker(join(into, 'one'), 'examples');
  const page = pageOf(shown);
  /* nobody signed in, and the page is the examples' person */
  const me = await page.wire.call(Identity.method.read, {});
  assert.equal(me.user?.name, PERSON.name);
  const atlas = await atlasOf(page);
  assert.match(atlas.name, /Atlas/);
  assert.deepEqual(page.states.at(-1), { state: 'ready', outcome: 'examples', record: {} });
  assert.equal(fetches, 1);
  const solution = await hierarchy(page.wire, atlas.id);
  assert.ok(solution.items.length > 10);

  /* the history is the one examples/history.yaml tells, ahead of and behind its remote */
  const log = await page.wire.call(Git.method.log, { projectId: atlas.id });
  assert.equal(log.commits[0].message, 'Add dedupe step to the meter readings pipeline');
  assert.equal(log.commits[0].author, PERSON.name);
  const state = await page.wire.call(Git.method.read, { projectId: atlas.id });
  assert.equal(state.roots[0]?.branch, 'develop');
  assert.equal(state.roots[0]?.ahead, 1);
  assert.equal(state.roots[0]?.behind, 3);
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
  await page.wire.call(Status.method.run, { projectId: atlas.id, itemId: target!.id, scope: RunScope.TARGET });
  const ran = await page.wire.call(Status.method.read, { projectId: atlas.id });
  assert.deepEqual(
    ran.runs.map(run => [run.itemId, run.label, run.environment, run.state]),
    [[target!.id, parts.defaultRun, parts.environment, RunState.RUNNING]],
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
    conversationId: agent.conversations[0].id,
  });
  assert.equal(over.messages.length, parts.conversations[0].messages.length);
  const names = new Map(solution.items.map(item => [item.id, item.name]));
  assert.deepEqual(
    over.messages[1].itemIds.map(id => names.get(id)),
    parts.conversations[0].messages[1].items,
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
  const other = pageOf(shown);
  assert.equal((await other.wire.call(Identity.method.read, {})).user?.name, PERSON.name);
  page.close();
  other.close();
  await wait(10);
});

test('a file system that holds the examples keeps what was done in it, and Start Over writes them again', async () => {
  const folder = join(into, 'two');
  const first = worker(folder, 'examples');
  const page = pageOf(first);
  const atlas = await atlasOf(page);
  const solution = await hierarchy(page.wire, atlas.id);
  const item = solution.items.find(found => found.name === parts.defaultRun)!;
  await page.wire.call(Solution.method.rename, { projectId: atlas.id, itemId: item.id, name: 'Deploy elsewhere' });
  page.close();
  await first.close();
  const fetched = fetches;

  /* a later worker on the same files, as the browser's database gives them at a later visit */
  const second = worker(folder, 'examples');
  const later = pageOf(second);
  const again = await atlasOf(later);
  const kept = await hierarchy(later.wire, again.id);
  assert.ok(kept.items.some(found => found.name === 'Deploy elsewhere'));
  assert.equal(fetches, fetched, 'the archive is not asked for again');

  later.control.postMessage({ startOver: true });
  for (let i = 0; i < 400 && fetches === fetched; i++) await wait(25);
  assert.equal(fetches, fetched + 1);
  for (let i = 0; i < 400 && later.states.at(-1)?.state !== 'ready'; i++) await wait(25);
  later.close();
  const fresh = pageOf(second);
  const anew = await atlasOf(fresh);
  const written = await hierarchy(fresh.wire, anew.id);
  assert.ok(written.items.some(found => found.name === parts.defaultRun));
  assert.ok(!written.items.some(found => found.name === 'Deploy elsewhere'));
  fresh.close();
  await wait(10);
});

test('a worker that starts on nothing has a workspace without a project, and no agent or environment', async () => {
  const shown = worker(join(into, 'three'), 'nothing');
  const page = pageOf(shown);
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
  const page = pageOf(shown, faults);
  const name = async (): Promise<string | undefined> => (await page.wire.call(Identity.method.read, {})).user?.name;
  assert.equal(await name(), PERSON.name);
  /* a question that is lost, and an answer that is lost, are a storage that does not answer; asked again, it does */
  faults.loseRequests = 1;
  await assert.rejects(name(), Unreachable);
  assert.equal(faults.loseRequests, 0);
  assert.equal(await name(), PERSON.name);
  faults.loseAnswers = 1;
  await assert.rejects(name(), Unreachable);
  assert.equal(faults.loseAnswers, 0);
  assert.equal(await name(), PERSON.name);
  faults.cut();
  assert.equal(await name(), PERSON.name, 'a new connection is asked of the worker');
  page.close();
  await wait(10);
});
