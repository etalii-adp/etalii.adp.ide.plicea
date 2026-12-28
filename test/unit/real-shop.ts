/* What the tests of git in a real workspace share: a small project in a repository of its own, a window on it by an
   account of the program, and a file with lines enough for two changes. */
import type { Item } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import type { DescMethodUnary, MessageInitShape, DescMessage, MessageShape } from '@bufbuild/protobuf';
import type { CallOptions } from '../../src/core/storage/backend';
import type { Workspace } from '../../src/core/service/workspace/stores/shared';
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fromBinary } from '@bufbuild/protobuf';
import {
  ChangeState,
  Git,
  GitSnapshotSchema,
  type GitSnapshot,
} from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { adp, commit, tempFolder, write } from './on-disk';
import { account, program, SILENT, type Page } from './program';
import { hierarchy, wait } from './support';

export const MD = 'kind: adp/document-markdown@0.0.1';
export const SHOP = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: docs0000, folder: docs',
    `id: note0000, file: notes.md, name: "Notes", ${MD}`,
  ]),
  '.gitignore': '.user.adp\npreview.cache\nbuild/\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'docs/.adp': adp('docs0000', 'Docs', 'structure-area', [`id: guid0000, file: guide.md, name: "Guide", ${MD}`]),
  'docs/guide.md': '# Guide\n',
  'docs/plain/loose.txt': 'loose\n',
};
export type Terminal = (...args: string[]) => string;
/* a repository with the shop committed in it, in a folder of the repository where `root` names one */
export async function shop(name: string, root = ''): Promise<{ repository: string; folder: string; git: Terminal }> {
  const repository = join(await tempFolder(name), 'clone');
  const folder = root ? join(repository, ...root.split('/')) : repository;
  await write(folder, SHOP);
  if (root) {
    await write(repository, { 'outside.txt': 'outside\n', 'other/also.txt': 'also\n' });
  }
  const git = commit(repository);
  git('config', 'user.name', 'A test');
  git('config', 'user.email', 'test@example.test');
  return { repository, folder, git };
}
/* what windowOn gives */
export type WindowOnMade = Promise<{
  projectId: string;
  items: Item[];
  id: (itemName: string) => string;
  read: () => Promise<GitSnapshot>;
  changes: () => Promise<string[]>;
  told: (from?: number) => GitSnapshot[];
  call: <I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ) => Promise<MessageShape<O>>;
}>;

/* a window on a project of the program, by an account that was made on it */
export async function windowOn(page: Page, folder: string): WindowOnMade {
  const added = await page.wire.call(Projects.method.add, { folder });
  const projectId = present(added.project, 'added.project').id;
  await page.wire.call(Projects.method.open, { projectId });
  /* a window that shows the project holds its root open, which is who is told of it */
  const items = (await hierarchy(page.wire, projectId)).items;
  const id = (itemName: string): string =>
    present(
      items.find(item => item.name === itemName),
      'the one asked of items',
    ).id;
  const read = (): Promise<GitSnapshot> => page.wire.call(Git.method.read, { projectId });
  /* the changes as lines: the item, the path there, its state and the name of its changelist */
  const changes = async (): Promise<string[]> => {
    const git = await read();
    const lists = new Map(git.changelists.map(list => [list.id, list.name]));
    return nth(git.roots, 0).changes.flatMap(group =>
      group.files.map(
        file =>
          `${items.find(item => item.id === group.itemId)?.name}: ${file.path} ${ChangeState[file.state]}` +
          (file.changelist ? ` in ${lists.get(file.changelist)}` : '') +
          (file.previousPath ? ` was ${file.previousPath}` : ''),
      ),
    );
  };
  const told = (from = 0): GitSnapshot[] =>
    page.events
      .slice(from)
      .filter(event => event.store === 'Git')
      .map(event => fromBinary(GitSnapshotSchema, event.changes));
  return { projectId, items, id, read, changes, told, call: page.wire.call.bind(page.wire) };
}
/* what opened gives */
export type OpenedMade = Promise<{
  close: () => void;
  projectId: string;
  items: Item[];
  id: (itemName: string) => string;
  read: () => Promise<GitSnapshot>;
  changes: () => Promise<string[]>;
  told: (from?: number) => GitSnapshot[];
  call: <I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ) => Promise<MessageShape<O>>;
  workspace: Workspace;
  home: string;
  page: Page;
}>;

/* Opens a folder as a project on a program for Dana Lee, with the page and window. */
export async function opened(folder: string, watched = false): OpenedMade {
  const { workspace, home } = await program(watched ? {} : { watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const window = await windowOn(page, folder);
  return {
    workspace,
    home,
    page,
    ...window,
    close: () => {
      page.wire.close();
      workspace.opened.close();
    },
  };
}
/* waits until something is so, as long as a watcher may take */
export async function until(what: string, so: () => boolean | Promise<boolean>): Promise<void> {
  for (let tried = 0; tried < 200; tried++) {
    if (await so()) {
      return;
    }
    await wait(25);
  }
  assert.fail(`It did not come to be that ${what}.`);
}

/* a file with lines enough that a change at its start and one at its end are two changes */
export const LINES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const lines = (first = 'one', last = 'nine'): string => [first, ...LINES.slice(1, -1), last].join('\n') + '\n';
