/* A page of somebody signed in on the program, with a clone of an example open, for the tests of the tools that read
   real files (spec 097): its items, their documents, what is on disk, a change typed in a terminal, what git says
   changed, and a second window on the same project. A page's connection can hold the answers to reading a document
   until a test lets them through. */
import type { Workspace } from '../../src/core/service/workspace/stores/shared';
import type { ProjectStorage } from '../../src/core/storage';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Storage, type Item, type Writable } from '../../src/core/storage';
import type { Backend, BackendState } from '../../src/core/storage/backend';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { cloneOfExample } from '../unit/on-disk';
import { CODE, page, PASSWORD, program, SILENT } from '../unit/program';
import { soon } from '../unit/support';

/* A page's connection whose answers to the reading of a document wait where a test says so: what is read is what the
   file held when the program read it, and it arrives when the test lets it. */
export class Held implements Backend {
  readonly name: string;
  private waiting: Array<() => void> | undefined;
  private readonly inner: Backend;

  constructor(inner: Backend) {
    this.inner = inner;

    this.name = inner.name;
  }
  hold(): void {
    this.waiting = [];
  }
  held(): number {
    return this.waiting?.length ?? 0;
  }
  release(): void {
    const waiting = this.waiting ?? [];
    this.waiting = undefined;
    for (const go of waiting) {
      go();
    }
  }
  call: Backend['call'] = async (method, request, options) => {
    const answer = await this.inner.call(method, request, options);
    const waiting = this.waiting;
    if (waiting && (method as unknown) === Content.method.read) {
      await new Promise<void>(go => waiting.push(go));
    }
    return answer;
  };
  watch(listener: Parameters<Backend['watch']>[0]): () => void {
    return this.inner.watch(listener);
  }
  get state(): BackendState {
    return this.inner.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.inner.onState(listener);
  }
  close(): void {
    this.inner.close();
  }
}

/* Waits until something is so, and fails saying what did not come about: after some three seconds, or after as many
   tries of five milliseconds as are given for what takes longer on a busy computer. */
export async function until(what: string, is: () => boolean | Promise<boolean>, most = 600): Promise<void> {
  for (let tries = 0; !(await is()); tries++) {
    assert.ok(tries < most, `${what} did not come about.`);
    await soon();
  }
}

/* what opened gives */
export type OpenedMade = Promise<{
  clone: { folder: string; git: (...args: string[]) => string };
  workspace: Workspace;
  backend: Held;
  storage: Storage;
  project: ProjectStorage;
  item: (path: string) => Promise<Item>;
  doc: <T>(of: Item) => Promise<Writable<T>>;
  onDisk: (path: string) => Promise<string>;
  typed: (path: string, text: string) => Promise<void>;
  changed: (path: string) => string[];
  second: () => Promise<{
    backend: Held;
    project: ProjectStorage;
    item: (path: string) => Promise<Item>;
    doc: <T>(of: Item) => Promise<Writable<T>>;
  }>;
}>;

/* a page of somebody who is signed in on a program, with a clone of an example open */
export async function opened(example: string): OpenedMade {
  const clone = await cloneOfExample(example);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const backend = new Held(page(workspace).wire);
  const storage = new Storage(backend);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(clone.folder)).id);
  const item = async (path: string): Promise<Item> => {
    const found = await project.solution.revealPath(path);
    assert.ok(found, path);
    return found;
  };
  /* the document of an item once it is there, as one a test may change */
  const doc = async <T>(of: Item): Promise<Writable<T>> => {
    await until(`The document of ${of.name}`, () => project.content.doc(of) !== undefined);
    return structuredClone(project.content.doc<T>(of)) as Writable<T>;
  };
  const onDisk = (path: string): Promise<string> => readFile(join(clone.folder, path), 'utf8');
  /* somebody changes a file in a terminal, and the program hears of it */
  const typed = async (path: string, text: string): Promise<void> => {
    await writeFile(join(clone.folder, path), text);
    await workspace.opened.changed(project.info.id, [path]);
  };
  const changed = (path: string): string[] =>
    clone
      .git('diff', '--', path)
      .split('\n')
      .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+)/.test(line));
  /* a second window of the same person on the same project */
  const second = async () => {
    const backend = new Held(page(workspace).wire);
    const other = new Storage(backend);
    await other.identity.load();
    await other.identity.signIn(other.identity.workspace, 'dana@example.test', PASSWORD, false);
    await Promise.all([other.catalogue.load(), other.projects.load()]);
    const theirs = await other.open(project.info.id);
    const found = async (path: string): Promise<Item> => {
      const at = await theirs.solution.revealPath(path);
      assert.ok(at, path);
      return at;
    };
    const shown = async <T>(of: Item): Promise<Writable<T>> => {
      await until(`The document of ${of.name} in the second window`, () => theirs.content.doc(of) != null);
      return structuredClone(theirs.content.doc<T>(of)) as Writable<T>;
    };
    return { backend, project: theirs, item: found, doc: shown };
  };
  return { clone, workspace, backend, storage, project, item, doc, onDisk, typed, changed, second };
}
