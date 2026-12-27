/* A component in a project on disk, as the tests of the tool open it, and what the checks of its types come to. */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { present } from '../../../../../core/platform/present';
import type { Item } from '../../../../../core/client/common/tool/kit';
import { Storage, type ProjectStorage } from '../../../../../core/storage';
import type { Opened } from '../../../../../core/service/workspace/stores/opened';
import { until } from '../../../../../../test/support/real-files';
import { CODE, page, PASSWORD, program, SILENT } from '../../../../../../test/unit/program';

/** A project opened of a folder, with what a test reads and does of a component in it. */
export interface OpenedComponent {
  readonly folder: string;
  readonly workspace: Awaited<ReturnType<typeof program>>['workspace'];
  readonly storage: Storage;
  readonly project: ProjectStorage;
  readonly opened: Opened;
  readonly text: (path: string) => Promise<string>;
  readonly changed: (...paths: string[]) => Promise<void>;
  /* what a person types in a file elsewhere */
  readonly typed: (path: string, change: (text: string) => string) => Promise<void>;
  readonly at: (path: string) => Promise<Item>;
  readonly checked: (item: Item) => ReturnType<ProjectStorage['status']['checked']>;
  /* what the check of an item found, as path(line,column): code message */
  readonly found: (item: Item) => string[];
  readonly ended: (item: Item) => Promise<void>;
}
/** Opens a folder as a project, with what a test reads and does of the component at a path of it. */
export async function openedAt(folder: string): Promise<OpenedComponent> {
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const storage = new Storage(page(workspace).wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(folder)).id);
  const opened = present(await workspace.opened.known(project.info.id), 'the opened project');
  const text = (path: string): Promise<string> => readFile(join(folder, path), 'utf8');
  const changed = (...paths: string[]): Promise<void> => workspace.opened.changed(project.info.id, paths);
  return {
    folder,
    workspace,
    storage,
    project,
    opened,
    text,
    changed,
    /* what a person types in a file elsewhere */
    async typed(path: string, change: (text: string) => string) {
      await writeFile(join(folder, path), change(await text(path)));
      await changed(path);
    },
    at: async (path: string): Promise<Item> => present(await project.solution.revealPath(path), path),
    checked: (item: Item) => project.status.checked(item),
    /* what the check of an item found, as path(line,column): code message */
    found: (item: Item): string[] =>
      opened.checks
        .found()
        .filter(one => one.itemId === item.id)
        .map(one => `${one.path}(${one.line ?? 0},${one.column ?? 0}): ${one.code ?? one.severity} ${one.message}`),
    /* the first check loads the compiler and its libraries, which takes many seconds on a runner that is busy with the
       other tests: a minute at most */
    ended: (item: Item) =>
      until('The check', () => !!project.status.checked(item) && !under(project.status.checked(item)), 12_000),
  };
}
const under = (checked: { readonly state: string } | undefined): boolean =>
  checked?.state === 'waiting' || checked?.state === 'checking';
