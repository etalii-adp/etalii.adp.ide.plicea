/* The contract tests on the examples (research R20; etalii.adp spec 109, T036): the expectations of
   test/unit/contract/ held against the program's service on the example archive, with the browser's git, as a worker
   of a page runs it. contract.test.ts holds the same expectations against the program on a clone, with the git of
   the computer. Somebody else is another page of the same service. */
// tag: real git
import { fromBinary } from '@bufbuild/protobuf';
import type { Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import {
  Solution,
  SolutionChangesSchema,
  type SolutionChanges,
} from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { contentContract } from './contract/content';
import { solutionContract, type Subject } from './contract/solution';
import { after, test } from 'node:test';
import { exampleServer, hierarchy, wait } from './support';

/* what the service tells a page arrives over the worker's port a while after the call that changed it, later on a
   computer that is busy: told waits until nothing more has arrived for a moment, so a change that is late is not taken
   for one that was not told, nor told with the next one */
const QUIET_MS = 150;
const TOLD_WITHIN_MS = 5000;

/* every service is closed when the file is done, also one whose test failed before it closed it: an open one keeps
   the file's process from ending */
const open = new Set<() => Promise<void>>();
after(() => Promise.all([...open].map(close => close())));

async function onExamples(): Promise<Subject> {
  const server = await exampleServer();
  let closed: Promise<void> | undefined;
  const close = (): Promise<void> => (closed ??= server.close());
  open.add(close);
  const page = server.page();
  const other = server.page();
  const events: Event[] = [];
  page.wire.watch(event => events.push(event));
  const projectId = (await page.wire.call(Projects.method.read, {})).lastOpenedId;
  await page.wire.call(Projects.method.open, { projectId });
  await other.wire.call(Projects.method.open, { projectId });
  let read = 0;
  return {
    call: (method, request, options) => page.wire.call(method, request, options),
    projectId,
    told: async (): Promise<Array<SolutionChanges & { revision: number }>> => {
      for (let seen = -1, since = Date.now(); seen !== events.length && Date.now() - since < TOLD_WITHIN_MS;) {
        seen = events.length;
        await wait(QUIET_MS);
      }
      const told = events
        .slice(read)
        .filter(event => event.store === 'Solution')
        .map(event => ({ ...fromBinary(SolutionChangesSchema, event.changes), revision: event.revision }));
      read = events.length;
      return told;
    },
    everything: async () => (await hierarchy(other.wire, projectId)).items,
    rename: async (itemId, name) => {
      await other.wire.call(Solution.method.rename, { projectId, itemId, name });
    },
    close: () => void close(),
  };
}

for (const [says, check] of [...solutionContract(onExamples), ...contentContract(onExamples)]) {
  test(`the program’s service on the examples: ${says}`, check);
}
