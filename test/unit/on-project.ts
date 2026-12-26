/* A project of a folder on disk, open in the page of somebody who is signed in on a program: what the tests of a
   document that is a file of its own ask of it, whichever tool the document is of. */
import type { Workspace } from '../../src/core/service/workspace/stores/shared';
import type { ProjectStorage, Problem } from '../../src/core/storage';
import assert from 'node:assert/strict';
import { readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Storage, type Item, type Writable } from '../../src/core/storage';
import { CODE, page, PASSWORD, program, SILENT } from './program';
import { soon } from './support';

/* Waits until something is so, and fails saying what did not come about. */
export async function until(what: string, is: () => boolean | Promise<boolean>): Promise<void> {
  for (let tries = 0; !(await is()); tries++) {
    assert.ok(tries < 600, `${what} did not come about.`);
    await soon();
  }
}
/* what onProject gives */
export type OnProjectMade<T> = Promise<{
  folder: string;
  repository: string;
  git: (...args: string[]) => string;
  workspace: Workspace;
  storage: Storage;
  project: ProjectStorage;
  item: (path: string) => Promise<Item>;
  doc: (of: Item) => Promise<Writable<T>>;
  second: () => Promise<{
    project: ProjectStorage;
    item: (path: string) => Promise<Item>;
    doc: (of: Item) => Promise<Writable<T>>;
  }>;
  onDisk: (path: string) => Promise<string>;
  there: (path: string) => Promise<boolean>;
  typed: (path: string, text: string | null) => Promise<void>;
  lines: (path: string) => string[];
  staged: () => string[];
  level: (path: string) => Promise<string[]>;
  errors: () => Problem[];
  warnings: () => Problem[];
}>;

/* a page of somebody who is signed in on a program, with the project of a folder open */
export async function onProject<T>(
  folder: string,
  git: (...args: string[]) => string,
  repository = folder,
): OnProjectMade<T> {
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const storage = new Storage(page(workspace).wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(folder)).id);
  const item = async (path: string): Promise<Item> => {
    const found = await project.solution.revealPath(path);
    assert.ok(found, path);
    return found;
  };
  /* the document of an item once it is there, as one a test may change */
  const doc = async (of: Item): Promise<Writable<T>> => {
    await until(`The document of ${of.name}`, () => project.content.doc(of) != null);
    return structuredClone(project.content.doc<T>(of)) as Writable<T>;
  };
  /* a second window of the same person on the same project */
  const second = async () => {
    const other = new Storage(page(workspace).wire);
    await other.identity.load();
    await other.identity.signIn(other.identity.workspace, 'dana@example.test', PASSWORD, false);
    await Promise.all([other.catalogue.load(), other.projects.load()]);
    const theirs = await other.open(project.info.id);
    const found = async (path: string): Promise<Item> => {
      const at = await theirs.solution.revealPath(path);
      assert.ok(at, path);
      return at;
    };
    const shown = async (of: Item): Promise<Writable<T>> => {
      await until(`The document of ${of.name} in the second window`, () => theirs.content.doc(of) != null);
      return structuredClone(theirs.content.doc<T>(of)) as Writable<T>;
    };
    return { project: theirs, item: found, doc: shown };
  };
  const onDisk = (path: string): Promise<string> => readFile(join(folder, path), 'utf8');
  const there = (path: string): Promise<boolean> =>
    stat(join(folder, path)).then(
      () => true,
      () => false,
    );
  /* somebody changes a file in a terminal, and the program hears of it */
  const typed = async (path: string, text: string | null): Promise<void> => {
    if (text === null) {
      await rm(join(folder, path));
    } else {
      await writeFile(join(folder, path), text);
    }
    await workspace.opened.changed(project.info.id, [path]);
  };
  /* the lines git diff takes away from a file and adds to it */
  const lines = (path: string): string[] =>
    git('diff', '--', path)
      .split('\n')
      .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+) /.test(line));
  /* what git says changed once everything is staged, so that a rename shows as one */
  const staged = (): string[] => {
    git('add', '--all');
    const found = git('status', '--porcelain').split('\n').filter(Boolean).sort();
    git('reset', '--quiet');
    return found;
  };
  /* the elements of a level as "name | id | icon", in their order; the icon of its kind shows as none */
  const level = async (path: string): Promise<string[]> => {
    const of = await item(path);
    await project.solution.expand(of, level);
    return (of.children ?? []).map(child => `${child.name} | ${child.id} | ${child.icon ?? ''}`);
  };
  const errors = () => project.status.problems.filter(problem => problem.severity === 'error');
  const warnings = () => project.status.problems.filter(problem => problem.severity === 'warning');
  return {
    folder,
    repository,
    git,
    workspace,
    storage,
    project,
    item,
    doc,
    second,
    onDisk,
    there,
    typed,
    lines,
    staged,
    level,
    errors,
    warnings,
  };
}
