/* Which repository a file belongs to: the project's own, or one that is linked in it. */
import type { Call, DiskProject, Node, Opened, Workspace } from '../../host';
import { BY_GIT, type CommitFileInit, type LinkedRoot, fileOf, pathOf } from '../../context';
import { Refused } from '../../../../../../ide/ide-hierarchy/0.0.1/service/public';
import {
  type Changed,
  type FileRead,
  GitRefused,
  type RootRead,
} from '../../../../../../ide/ide-git/0.0.1/service/public';
import type { FileRef } from '../../../../../../../core/storage/gen/adp/storage/v1/git_pb';

/** What the rest of it takes of this. */
export interface GitLinkedParts {
  readonly viewOf: (whole: Opened, id: string) => Opened | undefined;
  readonly project: (request: { projectId: string; root?: string }, call: Call) => Promise<Opened>;
  readonly linkedRoot: (opened: Opened, root: string) => Promise<LinkedRoot>;
  readonly linkedBy: (opened: Opened, root: string) => Promise<LinkedRoot | undefined>;
  readonly own: (opened: Opened, root: string) => Promise<void>;
  readonly fileUnder: (disk: DiskProject, link: Node, file: FileRead) => CommitFileInit;
  readonly inLinked: (linked: LinkedRoot, named: string) => string;
  readonly now: (opened: Opened) => Promise<RootRead>;
  readonly seen: (opened: Opened) => Promise<RootRead>;
  readonly named: (disk: DiskProject, state: RootRead, files: readonly FileRef[]) => Changed[];
  readonly byGit: <T>(run: () => Promise<T>) => Promise<T>;
  readonly namedBy: (disk: DiskProject, file: FileRef | undefined) => string;
  readonly fileOfLinked: (opened: Opened, linked: LinkedRoot, file: FileRef | undefined) => string;
}

/** Which repository a file belongs to: the project's own, or one that is linked in it. */
export function makeGitLinked(workspace: Workspace): GitLinkedParts {
  /* The project a call is for, with what git says of the root it names: the project's own, or that of a folder a link
     reads as it is checked out, which is changed as the project's own is. */
  const project = async (request: { projectId: string; root?: string }, call: Call): Promise<Opened> => {
    const opened = await workspace.opened.of(call, request.projectId);
    if (!request.root) {
      return opened;
    }
    await opened.disk.levelsRead();
    return viewOf(opened, request.root) ?? opened;
  };
  const viewOf = (whole: Opened, id: string): Opened | undefined => {
    const git = whole.roots.get(id);
    return git && { ...whole, git, whole, rootId: id };
  };
  /* the repository a link reads from the clone the program keeps, by the id of the link */
  const linkedRoot = async (opened: Opened, root: string): Promise<LinkedRoot> => {
    await opened.disk.levelsRead();
    const found = opened.disk.linkedRoots().find(one => one.link.id === root);
    if (!found) {
      throw new Refused('unknown', 'That repository is not one of this project.');
    }
    return found;
  };
  /* the linked repository a call names that is only read, and none where it names one that is changed here */
  const linkedBy = (opened: Opened, root: string): Promise<LinkedRoot | undefined> =>
    root && root !== opened.rootId ? linkedRoot(opened, root) : Promise.resolve(undefined);
  /* A call that changes a repository names the project's own, or one of a folder that is checked out: a clone the
     program keeps is read, and nothing in it is changed from here (FR-040, FR-041). */
  const own = async (opened: Opened, root: string): Promise<void> => {
    if (root && root !== opened.rootId) {
      throw workspace.readOnly((await linkedRoot(opened, root)).link);
    }
  };
  /* a file of a linked repository as a page is told it: under the link, with the item it is of */
  const fileUnder = (disk: DiskProject, link: Node, file: FileRead): CommitFileInit =>
    fileOf(disk, {
      ...file,
      path: `${link.path}/${file.path}`,
      previous: file.previous ? `${link.path}/${file.previous}` : undefined,
    });
  /* the path in a linked repository of a file a page names under the link, or of the link's folder for none */
  const inLinked = (linked: LinkedRoot, named: string): string => {
    const { link, followed } = linked;
    if (named && named !== link.path && !named.startsWith(link.path + '/')) {
      throw new Refused('invalid', `That file is not of ${link.found.name}.`);
    }
    return [followed.root, named.slice(link.path.length + 1)].filter(Boolean).join('/');
  };
  /* The state as it is now, of a repository git can be asked of. What is another since it was read last is something
     git did in a terminal, and is told: a watcher that says so a moment later finds nothing new to tell. A command
     acts on what the files are at this moment, also where nobody said yet that one changed, so git is asked. */
  const now = async (opened: Opened): Promise<RootRead> => {
    const state = await opened.git.refresh();
    if (state.unavailable) {
      throw new Refused('unavailable', state.unavailable);
    }
    return state;
  };
  /* The state for a call that only reads: as it was last read where git's own files say that git did nothing since,
     and read again, and told, where they say it did. Several windows that ask after one change are answered by what
     that change read: a start of git each is what made them slow (record of spec 101, section 6). */
  const seen = async (opened: Opened): Promise<RootRead> => {
    const state = await opened.git.seen();
    if (state.unavailable) {
      throw new Refused('unavailable', state.unavailable);
    }
    return state;
  };
  /* the changes a page names, each as it is now: one that is no longer a change is refused */
  const named = (disk: DiskProject, state: RootRead, files: readonly FileRef[]): Changed[] => {
    const changed = new Map(state.changed.map(change => [change.path, change]));
    const found = new Map<string, Changed>();
    for (const file of files) {
      const path = pathOf(disk, file);
      const change = changed.get(path);
      if (!change) {
        throw new Refused('gone', `${path} is not changed any more.`);
      }
      found.set(path, change);
    }
    return [...found.values()];
  };
  /* git's own words, where it is git that refused */
  const byGit = async <T>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof GitRefused) {
        throw new Refused(error.missing ? 'unavailable' : BY_GIT, error.words);
      }
      throw error;
    }
  };
  /* the path from the project's root folder a page names: an item by its file, or by its folder where it is one */
  const namedBy = (disk: DiskProject, file: FileRef | undefined): string =>
    file?.itemId ? pathOf(disk, file).replace(/\/$/, '') : (file?.path ?? '');
  /* the file of a linked repository a page names, which is one: by its path from the repository's folder */
  const fileOfLinked = (opened: Opened, linked: LinkedRoot, file: FileRef | undefined): string => {
    const named = namedBy(opened.disk, file);
    if (!named || named === linked.link.path) {
      throw new Refused('invalid', 'No file was named.');
    }
    return inLinked(linked, named);
  };
  return {
    viewOf,
    project,
    linkedRoot,
    linkedBy,
    own,
    fileUnder,
    inLinked,
    now,
    seen,
    named,
    byGit,
    namedBy,
    fileOfLinked,
  };
}
