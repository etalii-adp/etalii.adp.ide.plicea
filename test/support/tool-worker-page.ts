/* The page of test/e2e/tool-worker.mjs: it opens the first project of the online version's examples as any page does, makes a
   test note in it, and asks the test note's service for work through the project's own store. */
import { backendFor } from '../../src/core/service/backends';
import { Storage } from '../../src/core/storage';

async function made(): Promise<(args: object) => Promise<unknown>> {
  const storage = new Storage(await backendFor('browser', ''));
  await storage.projects.load();
  const project = await storage.open(storage.projects.lastOpenedId);
  const { item: note } = await project.solution.add(project.solution.root, 'test-note');
  return args => project.tools.call(note.id, 'work', args);
}
const ready = made();
(globalThis as typeof globalThis & { work: (args: object) => Promise<unknown> }).work = async args =>
  (await ready)(args).catch((error: unknown) => ({ refused: (error as Error).message }));
