/* The wire's connection over a MessagePort (etalii.adp spec 105, T020): a page reaches the program in the online version's
   worker with the same envelopes as over a WebSocket. A call, a refusal and a change cross it as they cross the
   loopback's connection; the page's side opens only when the worker says so, with the visitor's token; a connection the
   worker closes is made again; and one the worker cannot serve says why. */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Refused } from '../../src/core/storage';
import { portSocket, sayClosed, sayOpen, type PortSocket } from '../../src/core/service/backends/worker/port-socket';
import { Wire } from '../../src/core/service/backends/common/wire/client';
import { attach } from '../../src/core/service/workspace/service';
import type { Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { PERSON } from './example-server';
import { exampleServer, hierarchy, wait } from './support';

/* retries are quick, while a call may take as long as a loaded runner of the unit tests needs to open the example
   (the whole first test took 11 to 16 s there, of which one call could pass 5 s) */
const quick = { limitMs: 20_000, retryMs: [5, 5, 5], pingMs: 0 };

test('calls, refusals and changes cross a port, and the page’s side opens with the token the worker gives', async () => {
  const server = await exampleServer();
  after(() => server.close());
  const workspace = present(await server.shown.ready(), '(await server.shown.ready())');
  const token = await workspace.accounts.signIn(
    present(
      workspace.accounts.all.find(account => account.email === PERSON.email),
      'the one asked of workspace.accounts.all',
    ),
    false,
  );
  const sockets: PortSocket[] = [];
  let tokenSeen = '';
  const wire = new Wire(
    'clone',
    () => {
      const { port1, port2 } = new MessageChannel();
      /* the worker's side, as src/core/client/worker/main.ts makes it */
      attach(workspace, portSocket(port2, { opened: true }));
      sayOpen(port2, token);
      const near = portSocket(port1);
      sockets.push(near);
      return near;
    },
    { ...quick, session: () => (tokenSeen = sockets.at(-1)?.session ?? '') },
  );
  const events: Event[] = [];
  wire.watch(e => events.push(e));
  const projects = await wire.call(Projects.method.read, {});
  assert.equal(tokenSeen, token);
  await wire.call(Projects.method.open, { projectId: projects.lastOpenedId });
  const solution = await hierarchy(wire, projects.lastOpenedId);
  const pipelines = present(
    solution.items.find(x => x.name === 'Pipelines'),
    'the one asked of solution.items',
  ).id;
  events.length = 0;
  const added = await wire.call(Solution.method.add, {
    projectId: projects.lastOpenedId,
    parentId: pipelines,
    kind: 'pipeline',
  });
  assert.ok(events.some(e => e.store === 'Solution'));
  const no = await wire
    .call(Solution.method.rename, { projectId: projects.lastOpenedId, itemId: added.itemId, name: 'Customer sync' })
    .catch((e: unknown) => e);
  assert.ok(no instanceof Refused);

  /* the worker lets a connection go: the page makes another, and goes on */
  nth(sockets, 0).close();
  await wait(30);
  assert.equal((await wire.call(Projects.method.read, {})).lastOpenedId, projects.lastOpenedId);
  assert.ok(sockets.length >= 2);
  wire.close();
});

test('a connection the worker cannot serve is closed with the reason, and the page counts as offline after its tries', async () => {
  const reasons: string[] = [];
  const wire = new Wire(
    'clone',
    () => {
      const { port1, port2 } = new MessageChannel();
      const near = portSocket(port1);
      setTimeout(() => {
        sayClosed(port2, 'GitHub cannot be reached.');
      });
      setTimeout(() => reasons.push(near.reason), 20);
      return near;
    },
    quick,
  );
  const failed = await wire.call(Projects.method.read, {}).catch((e: unknown) => e);
  assert.ok(failed instanceof Error);
  assert.equal(wire.state, 'offline');
  await wait(25);
  assert.ok(reasons.includes('GitHub cannot be reached.'), reasons.join(','));
  wire.close();
});
