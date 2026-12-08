/* What more than one file of unit tests uses: a page on a world, an item by its name, a refusal caught, and a wait. */
import { Refused, Storage, type Item, type ProjectStorage } from '../../src/storage';
import type { Backend } from '../../src/storage/backend';
import { InPage } from '../../src/service/backends/common/in-page';
import type { World } from '../../src/service/common/core';
import type { Seed } from '../../src/service/backends/common/server/seed';
import { Solution, type SolutionSnapshot } from '../../src/storage/gen/adp/storage/v1/solution_pb';

/* a page on a world: its storage with what every page reads first, and how often it was told of a change it did not
   make. A test names what it reads beside that: the icon library, the New Project wizard */
export async function pageOn(
  world: World,
  ...also: ('icons' | 'wizard')[]
): Promise<{ storage: Storage; told: () => number; world: World }> {
  const storage = new Storage(new InPage('memory', world));
  let told = 0;
  storage.onForeign(() => {
    told++;
  });
  await Promise.all([
    storage.catalogue.load(),
    ...(also.includes('icons') ? [storage.catalogue.loadIcons()] : []),
    ...(also.includes('wizard') ? [storage.catalogue.loadWizard()] : []),
    storage.identity.load(),
    storage.projects.load(),
  ]);
  return { storage, told: () => told, world };
}
/* A project that is open with every level of its hierarchy held open, as in a window where every row of the Explorer
   is open, for a test that names items wherever they are. What a page is told of a level it does not hold open is
   tested by the tests that say so. */
const EVERY_ROW = { holds: 'every level' };
export async function opened(storage: Storage, id: string): Promise<ProjectStorage> {
  const project = await storage.open(id);
  for (const item of await project.solution.find({})) if (item.children) await project.solution.expand(item, EVERY_ROW);
  return project;
}
/* the whole hierarchy as one message, as a test reads it from a backend: the root, then every other item in the order
   they were made */
export async function hierarchy(backend: Backend, projectId: string): Promise<SolutionSnapshot> {
  const read = await backend.call(Solution.method.read, { projectId });
  const found = await backend.call(Solution.method.find, { projectId });
  const items = new Map(read.items.map(item => [item.id, item]));
  for (const level of found.levels) for (const item of level.items) items.set(item.id, item);
  read.items = found.itemIds.map(id => items.get(id)!);
  return read;
}
export const named = (project: ProjectStorage, name: string): Item => {
  for (const x of project.solution.all()) if (x.name === name) return x;
  throw new Error('No item is called ' + name);
};
/* the refusal something ends in */
export const refused = async (run: Promise<unknown>): Promise<Refused> => {
  try {
    await run;
  } catch (e) {
    if (e instanceof Refused) return e;
    throw e;
  }
  throw new Error('It was not refused.');
};
export const wait = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));
/* long enough for what a store tells in a microtask to have been told */
export const soon = (ms = 5): Promise<void> => wait(ms);

/* the documents of the items of one kind in the project the showcase opens, by the name of the item and by its id: a
   document as its tool reads it, which is JSON for most tools and the text itself for the rest */
export function documentsOf<T>(
  seed: Seed,
  world: World,
  kind: string,
): { byName: Record<string, T>; byId: Map<string, T> } {
  const state = world.project(seed.lastOpenedId);
  const byName: Record<string, T> = {};
  const byId = new Map<string, T>();
  for (const item of state.items.values()) {
    if (item.kind !== kind) continue;
    const text = seed.document(state, item, world);
    let read: unknown = text;
    try {
      read = JSON.parse(text);
    } catch {
      /* the text itself is the document */
    }
    byName[item.name] = read as T;
    byId.set(item.id, read as T);
  }
  return { byName, byId };
}

/* the program's service on the examples in the test's own process (etalii.adp spec 109, research R11) */
export { exampleServer } from './example-server';
