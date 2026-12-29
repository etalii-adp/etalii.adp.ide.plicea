/* The wire: calls as envelopes over a connection, and what happens when the connection loses a message, drops, or
   cannot be made at all. */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import { Refused, Storage, Unreachable, type BackendState } from '../../src/core/storage';
import { PROTOCOL, Wire, type WireOptions } from '../../src/core/service/backends/wire/client';
import type { Socket } from '../../src/core/service/backends/wire/socket';
import { noFaults, pair, type Faults } from '../../src/core/service/backends/loopback/pair';
import type { Server as Answers } from '../../src/core/service/calls/core';
import { EnvelopeSchema, type Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { connects } from './example-server';
import { exampleServer, hierarchy, opened as whole, wait } from './support';

/* what answers at the other end is the program's service on the examples: one of its own for a test */
type Server = Awaited<ReturnType<typeof exampleServer>>;
const servers: Server[] = [];
async function fresh(): Promise<Server> {
  const server = await exampleServer();
  servers.push(server);
  return server;
}
after(async () => {
  for (const server of servers) {
    await server.close();
  }
});
/* what answers the calls of a service, to put another answer in the place of one */
const answersOf = async (server: Server): Promise<Answers> =>
  present(await server.shown.ready(), '(await server.shown.ready())').server;

/* short times, so a test waits milliseconds where a page would wait seconds */
const quick: Partial<WireOptions> = { limitMs: 1500, retryMs: [5, 5, 5], pingMs: 0 };
const until = async (what: () => boolean | Promise<boolean>, ms = 3000): Promise<void> => {
  for (const end = Date.now() + ms; !(await what());) {
    if (Date.now() > end) {
      throw new Error('It did not happen in time.');
    }
    await wait(2);
  }
};

async function opened(
  server: Server,
  faults: Faults = noFaults(),
  options = quick,
): Promise<{ wire: Wire; projectId: string; pipelines: string; events: Event[]; states: BackendState[] }> {
  const { wire } = server.page(faults, options);
  const events: Event[] = [];
  const states: BackendState[] = [];
  wire.watch(e => events.push(e));
  wire.onState(s => states.push(s));
  /* the project is opened and read over a connection that has the time the first reading of it takes */
  const patient = server.page().wire;
  const projects = await patient.call(Projects.method.read, {});
  await patient.call(Projects.method.open, { projectId: projects.lastOpenedId });
  const solution = await hierarchy(patient, projects.lastOpenedId);
  await wire.call(Projects.method.open, { projectId: projects.lastOpenedId }, { limitMs: 20_000 });
  return {
    wire,
    projectId: projects.lastOpenedId,
    pipelines: present(
      solution.items.find(x => x.name === 'Pipelines'),
      'the one asked of solution.items',
    ).id,
    events,
    states,
  };
}
/* how many items the project has, asked over a connection of its own */
const itemCount = async (server: Server, projectId: string): Promise<number> =>
  (await server.page().wire.call(Solution.method.find, { projectId })).itemIds.length;

test('a call crosses the wire and back, a refusal arrives as one, and a change is told before its answer', async () => {
  const world = await fresh();
  const { wire, projectId, pipelines, events } = await opened(world);
  assert.equal(wire.state, 'ready');
  events.length = 0;
  let toldFirst = false;
  /* what is tested here is what crosses, not how soon: the short time of the wire is for the tests of what is lost, and
     a call on a busy runner took longer */
  const added = await wire
    .call(
      Solution.method.add,
      { projectId, parentId: pipelines, kind: 'data-pipeline' },
      { id: 'add-1', limitMs: 20_000 },
    )
    .then(r => {
      toldFirst = events.length > 0;
      return r;
    });
  assert.ok(toldFirst);
  assert.ok(events.some(e => e.cause === 'add-1'));
  const no = await wire
    .call(Solution.method.rename, { projectId, itemId: added.itemId, name: 'Customer sync' }, { limitMs: 20_000 })
    .catch((e: unknown) => e);
  assert.ok(
    no instanceof Refused && no.message === '"Customer sync" already exists in Pipelines.',
    `the rename was refused as a name that is taken, not ${String(no)}`,
  );
  /* git asks the remote before it refuses, which takes longer than the short time of the other calls on a runner */
  const push = await wire.call(Git.method.push, { projectId }, { limitMs: 20_000 }).catch((e: unknown) => e);
  assert.ok(
    push instanceof Refused && push.actionLabel === 'Update Project' && push.actionMethod.endsWith('/Update'),
    'what a refusal offers crosses with it',
  );
  wire.close();
});

test('a call whose message is lost is not answered, and the page is told so after its time', async () => {
  const world = await fresh();
  const faults = noFaults();
  const { wire, projectId, pipelines } = await opened(world, faults);
  const before = await itemCount(world, projectId);
  faults.loseRequests = 1;
  const lost = await wire
    .call(Solution.method.add, { projectId, parentId: pipelines, kind: 'data-pipeline' })
    .catch((e: unknown) => e);
  assert.ok(lost instanceof Unreachable);
  assert.equal(await itemCount(world, projectId), before, 'nothing was carried out');
  assert.equal(wire.state, 'ready');
  assert.ok(
    (await wire.call(Solution.method.add, { projectId, parentId: pipelines, kind: 'data-pipeline' })).itemId,
    'the next call goes through',
  );
  wire.close();
});

test('a command whose answer is lost is carried out once: after the connection is back it is asked again under its id and gets the answer it had', async () => {
  const world = await fresh();
  const faults = noFaults();
  const { wire, projectId, pipelines, states } = await opened(world, faults, { ...quick, limitMs: 8000 });
  const before = await itemCount(world, projectId);
  faults.loseAnswers = 1;
  const call = wire.call(
    Solution.method.add,
    { projectId, parentId: pipelines, kind: 'data-pipeline' },
    { id: 'add-once' },
  );
  await until(async () => (await itemCount(world, projectId)) === before + 1);
  states.length = 0;
  faults.cut();
  const added = await call;
  assert.deepEqual(states, ['connecting', 'ready']);
  assert.equal(await itemCount(world, projectId), before + 1, 'it was not carried out a second time');
  assert.ok(added.itemId);
  wire.close();
});

/* a clone that takes longer than a call may, and says how often it was started */
async function slowClone(world: Server, ms: number): Promise<{ started: () => number }> {
  let started = 0;
  (await answersOf(world)).on(Projects.method.clone, async () => {
    started++;
    await wait(ms);
    throw new Refused('not-here', `Cloned ${started} times.`);
  });
  return { started: () => started };
}

test('a call that says how long it may take is waited for that long, where another is given up after the time of the wire', async () => {
  const world = await fresh();
  await slowClone(world, 2500);
  const { wire } = await opened(world);
  const given = await wire.call(Projects.method.clone, {}).catch((e: unknown) => e);
  assert.ok(given instanceof Unreachable);
  const waited = await wire.call(Projects.method.clone, {}, { limitMs: 6000 }).catch((e: unknown) => e);
  assert.ok(waited instanceof Refused && waited.code === 'not-here', String(waited));
  /* which a page does for what has git talk to another computer: a clone, a fetch, an update and a push */
  const short = world.page(undefined, quick).wire;
  const call = short.call.bind(short);
  /* what is read to get there has the time it takes on a busy runner; the calls that are tested have the time of the wire */
  let reading = true;
  short.call = (method, request, options) => call(method, request, reading ? { limitMs: 20_000, ...options } : options);
  const storage = new Storage(short);
  await storage.projects.load();
  reading = false;
  const cloned = await storage.projects.clone('https://git.example.com/shop.git').catch((e: unknown) => e);
  assert.ok(cloned instanceof Refused && cloned.code === 'not-here', String(cloned));
  reading = true;
  const project = await whole(storage, storage.projects.lastOpenedId);
  reading = false;
  const slow = async (): Promise<never> => {
    await wait(2500);
    throw new Refused('not-here', 'It took its time.');
  };
  const answers = await answersOf(world);
  answers.on(Git.method.fetch, slow);
  answers.on(Git.method.update, slow);
  answers.on(Git.method.push, slow);
  for (const ask of [() => project.git.fetch(), () => project.git.update('merge'), () => project.git.push()]) {
    const answer = await ask().catch((e: unknown) => e);
    assert.ok(answer instanceof Refused && answer.message === 'It took its time.', String(answer));
  }
  wire.close();
});

test('a command that is sent again while it is still carried out, after a connection that was lost, is carried out once', async () => {
  const world = await fresh();
  const faults = noFaults();
  const clone = await slowClone(world, 300);
  const { wire, states } = await opened(world, faults);
  const call = wire.call(Projects.method.clone, {}, { id: 'clone-once', limitMs: 6000 }).catch((e: unknown) => e);
  await until(() => clone.started() === 1);
  states.length = 0;
  faults.cut();
  await until(() => states.includes('ready'));
  const answer = await call;
  assert.ok(answer instanceof Refused && answer.message === 'Cloned 1 times.', String(answer));
  assert.equal(clone.started(), 1);
  /* and asked once more under that id, it has the answer it had */
  const again = await wire.call(Projects.method.clone, {}, { id: 'clone-once' }).catch((e: unknown) => e);
  assert.ok(again instanceof Refused && again.message === 'Cloned 1 times.', String(again));
  assert.equal(clone.started(), 1);
  /* a command the storage failed at has no answer, and is carried out anew when it is asked again */
  let tried = 0;
  (await answersOf(world)).on(Projects.method.add, () => {
    if (!tried++) {
      return Promise.reject(new Error('The storage broke.'));
    }
    return {};
  });
  const broke = await wire.call(Projects.method.add, {}, { id: 'add-again' }).catch((e: unknown) => e);
  assert.ok(broke instanceof Error && !(broke instanceof Refused), String(broke));
  await wire.call(Projects.method.add, {}, { id: 'add-again' });
  assert.equal(tried, 2);
  wire.close();
});

test('a call made while the connection is away waits for it and is answered when it is back', async () => {
  const world = await fresh();
  const faults = noFaults();
  const { wire, projectId, states } = await opened(world, faults, { ...quick, limitMs: 8000 });
  states.length = 0;
  faults.cut();
  await until(() => wire.state === 'connecting');
  const solution = await hierarchy(wire, projectId);
  assert.ok(solution.items.length > 100);
  assert.equal(wire.state, 'ready');
  wire.close();
});

test('a storage that cannot be reached counts as offline after its tries, tells what waits, and is used again when it is back', async () => {
  const world = await fresh();
  let reachable = false;
  let tries = 0;
  const { connect, control } = connects(world.shown);
  let socket: ReturnType<typeof connect> | undefined;
  const wire = new Wire(
    'test',
    (): Socket => {
      tries++;
      if (!reachable) {
        throw new Error('refused');
      }
      return (socket = connect());
    },
    { ...quick, limitMs: 8000, session: () => socket?.session ?? '' },
  );
  const states: BackendState[] = [wire.state];
  wire.onState(s => states.push(s));
  const asked = Date.now();
  const waited = await wire.call(Projects.method.read, {}).catch((e: unknown) => e);
  assert.ok(waited instanceof Unreachable);
  assert.ok(Date.now() - asked < 1000, 'it is told when the storage counts as offline, well before its own time is up');
  assert.deepEqual(states, ['connecting', 'offline']);
  assert.ok(tries >= 3);
  reachable = true;
  await until(() => wire.state === 'ready');
  assert.ok((await wire.call(Projects.method.read, {})).projects.length > 0);
  wire.close();
  control.close();
});

test('a service that speaks another version of the protocol is not talked to', async () => {
  const wire = new Wire(
    'test',
    (): Socket => {
      const [near, far] = pair(noFaults(), () => false);
      far.onmessage = data => {
        if (fromBinary(EnvelopeSchema, data).kind.case === 'hello') {
          far.send(
            toBinary(
              EnvelopeSchema,
              create(EnvelopeSchema, { kind: { case: 'hello', value: { protocol: PROTOCOL + 1, peer: 'newer' } } }),
            ),
          );
        }
      };
      return near;
    },
    quick,
  );
  await until(() => wire.state === 'offline');
  assert.ok((await wire.call(Projects.method.read, {}).catch((e: unknown) => e)) instanceof Unreachable);
  wire.close();
});

test('a page that was cut off reads again what it missed, and is told once', async () => {
  const world = await fresh();
  const faults = noFaults();
  const mine = new Storage(world.page(faults, { ...quick, limitMs: 8000 }).wire);
  /* what the other page reads and writes has the time it takes on a busy runner, where a tool's work is loaded meanwhile */
  const theirs = new Storage(world.page(undefined, { ...quick, limitMs: 8000 }).wire);
  let told = 0;
  mine.onForeign(() => {
    told++;
  });
  for (const s of [mine, theirs]) {
    await Promise.all([s.catalogue.load(), s.identity.load(), s.projects.load()]);
  }
  const project = await whole(mine, mine.projects.lastOpenedId);
  const other = await whole(theirs, theirs.projects.lastOpenedId);
  const find = (name: string, from = other) =>
    present(
      [...from.solution.all()].find(x => x.name === name),
      'the value',
    );

  /* a connection that is cut hears nothing until it is back */
  faults.cut();
  await until(() => mine.state === 'connecting');
  const added = await other.solution.add(find('Pipelines'), 'data-pipeline');
  await other.solution.rename(added.item, 'While you were away');
  await until(() => mine.state === 'ready');
  /* the page may be back before the rename is made, as on a busy computer: it read the item as it was added then, and
     the rename is told to it afterwards */
  await until(() => project.solution.byId(added.item.id)?.name === 'While you were away');
  await until(
    () =>
      present(project.solution.byId(added.item.id), 'project.solution.byId(added.item.id)').parent?.name ===
      'Pipelines',
  );
  await until(() => present(project.solution.byId(added.item.id), 'project.solution.byId(added.item.id)').vcs === 'U');
  assert.ok(told >= 1);
});
