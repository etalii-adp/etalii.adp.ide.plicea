/* Loads the examples a seed starts from, each folder of them as the module of its own the build wrote, with the folders
   the links of each lead into: an example and what it links are loaded together, and nothing of the examples before
   it is asked for. A folder is loaded once. */
import type { ExampleFiles } from './bundle';
import { FOLDERS } from './gen/examples';

const loaded = new Map<string, Promise<ExampleFiles>>();
const once = (folder: string): Promise<ExampleFiles> => {
  const of = FOLDERS[folder];
  if (!of) return Promise.reject(new Error(`examples/${folder} is no folder of the examples`));
  let loading = loaded.get(folder);
  if (!loading) loaded.set(folder, (loading = of.load()));
  return loading;
};
/* the folders of the examples that hold a project: those the New Project wizard can make a copy of */
export const exampleFolders = (): string[] => Object.keys(FOLDERS).filter(folder => FOLDERS[folder].project);

/* the folders and every folder their links lead into, through the links of those as well */
export function folderWith(folders: readonly string[]): string[] {
  const all = new Set<string>();
  const add = (folder: string): void => {
    if (all.has(folder)) return;
    all.add(folder);
    for (const next of FOLDERS[folder]?.leads ?? []) add(next);
  };
  folders.forEach(add);
  return [...all];
}

/* the files and the pages of the folders, and of what they lead into, as one */
export async function examplesIn(folders: readonly string[]): Promise<ExampleFiles> {
  const all = await Promise.all(folderWith(folders).map(once));
  return {
    files: Object.assign({}, ...all.map(one => one.files)) as Record<string, string>,
    pictures: Object.assign({}, ...all.map(one => one.pictures ?? {})) as Record<string, string>,
    pages: Object.assign({}, ...all.map(one => one.pages)) as ExampleFiles['pages'],
  };
}
