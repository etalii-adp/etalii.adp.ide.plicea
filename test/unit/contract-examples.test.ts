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
import { exampleServer, hierarchy, soon } from './support';

async function onExamples(): Promise<Subject> {
  const server = await exampleServer();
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
    told: async (): Promise<(SolutionChanges & { revision: number })[]> => {
      await soon();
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
    close: () => void server.close(),
  };
}

solutionContract('the program’s service on the examples', onExamples);
contentContract('the program’s service on the examples', onExamples);
