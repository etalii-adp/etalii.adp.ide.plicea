/* What more than one file of unit tests uses: an open project, an item by its name, a refusal caught, and a wait. */
import { Refused, Storage, type Item, type ProjectStorage } from '../../src/storage';
import type { Backend } from '../../src/storage/backend';
import { Solution, type SolutionSnapshot } from '../../src/storage/gen/adp/storage/v1/solution_pb';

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
/* Waits until what is checked holds, for a test of what a page does on its own after a while (reading levels again,
   say), which a busy computer does later than an idle one; gives up after a while, and the test's assertion then says
   what is wrong. */
export async function until(check: () => boolean, within = 5000): Promise<void> {
  const end = Date.now() + within;
  while (!check() && Date.now() < end) await wait(10);
}

/* the documents of the items of one kind in an open project, by the name of the item and by its id: each as its
   tool is handed it */
export async function documentsOf<T>(
  project: ProjectStorage,
  kind: string,
): Promise<{ byName: Record<string, T>; byId: Map<string, T> }> {
  const byName: Record<string, T> = {};
  const byId = new Map<string, T>();
  for (const item of project.solution.all()) {
    if (item.kind !== kind) continue;
    let read = project.content.doc<T>(item);
    for (let tries = 0; tries < 400 && read === undefined; tries++) {
      await soon();
      read = project.content.doc<T>(item);
    }
    if (read === undefined || read === null) throw new Error(`${item.name} did not arrive as a document.`);
    byName[item.name] = read as T;
    byId.set(item.id, read as T);
  }
  return { byName, byId };
}

/* the project the examples open, on a service of its own: closed by what is returned */
export async function exampleProject(): Promise<{ project: ProjectStorage; close: () => Promise<void> }> {
  const server = await exampleServer();
  const { storage } = await server.storage();
  return { project: await opened(storage, storage.projects.lastOpenedId), close: () => server.close() };
}

/* the program's service on the examples in the test's own process (etalii.adp spec 109, research R11) */
import { exampleServer } from './example-server';
export { exampleServer };
