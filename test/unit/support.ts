/* What more than one file of unit tests uses: a page on a world, an item by its name, a refusal caught, and a wait. */
import { Refused, Storage, type Item, type ProjectStorage } from '../../src/storage';
import { InPage } from '../../src/storage/backends/common/in-page';
import type { World } from '../../src/storage/backends/common/server/core';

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
