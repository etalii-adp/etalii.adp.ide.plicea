/* Git, as the program answers it (FR-027 to FR-037; contracts/storage-contract.md, "Git"): the state of the repository
   the project's root folder is in, read from git itself, the changelists and the recent messages of who asks, and
   committing and rolling back the files that are named. What a terminal's git did shows by itself: git's own folder
   is watched. A file is named by the element it is of and its path there, as the page lists it; here it is a path of
   the project's root folder, and nothing outside that folder can be named. */
import { join } from 'node:path';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../../src/storage/backend';
import type { Call } from '../../src/storage/backends/common/server/core';
import {
  ChangeState,
  Git,
  GitSnapshotSchema,
  type ChangedFileSchema,
  type FileRef,
} from '../../src/storage/gen/adp/storage/v1/git_pb';
import { newShortGuid } from '../../src/storage/ids';
import { SETTINGS_FILE } from '../../src/storage/rules';
import { plural } from '../../src/storage/text';
import type { Account } from '../accounts';
import {
  add,
  committedWith,
  KeptLists,
  listOf,
  move,
  prune,
  remove,
  rename,
  setActive,
  type Lists,
} from '../git/changelists';
import { commit, rollback } from '../git/commit';
import { GitRefused } from '../git/run';
import { KeptShelf, shelve, shelvedOf, unshelve } from '../git/shelf';
import type { Changed, RootRead } from '../git/status';
import type { DiskProject, Node } from '../project';
import { inTurn } from './history';
import type { Opened } from './opened';
import { accountOf, type Workspace } from './shared';

type Snapshot = MessageInitShape<typeof GitSnapshotSchema>;
type FileInit = MessageInitShape<typeof ChangedFileSchema>;

export const NOT_YET = 'not-yet';
/* git refused: the message is git's own words */
export const BY_GIT = 'git';
const NOBODY: Call = { id: '', user: '' };

/* the element a path is, or the nearest one it is in, as far as the levels were read */
function ownerOf(disk: DiskProject, path: string): Node {
  for (let at = path; at; at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '') {
    const node = disk.at(at);
    if (node) return node;
  }
  return disk.root;
}
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
/* a path of the project's root folder as its owner names it: an element that is a file by its name, and a file in an
   element that is a folder by its path from there */
const inOwner = (owner: Node, path: string): string =>
  owner.path === path ? nameOf(path) : owner.path ? path.slice(owner.path.length + 1) : path;
/* the path of the project's root folder a page names by an element and a path there */
function pathOf(disk: DiskProject, file: FileRef): string {
  const owner = disk.node(file.itemId);
  if (!owner) throw new Refused('gone', 'That file is of an item that is no longer there.');
  if (!owner.found.folder) return owner.path;
  return owner.path ? `${owner.path}/${file.path}` : file.path;
}

export function serveGit(workspace: Workspace): void {
  const { server } = workspace;
  const lists = new Map<string, KeptLists>();
  /* the changelists of the accounts of a project, each kept in the account's own folder of the data folder */
  const listsOf = (projectId: string): KeptLists => {
    let kept = lists.get(projectId);
    if (!kept)
      lists.set(
        projectId,
        (kept = new KeptLists(accountId =>
          join(workspace.folders.data, 'accounts', accountId, 'projects', projectId, 'changelists.yaml'),
        )),
      );
    return kept;
  };
  const shelves = new Map<string, KeptShelf>();
  /* the shelf of the accounts of a project, each kept in the account's own folder of the data folder as well */
  const shelfOf = (projectId: string): KeptShelf => {
    let kept = shelves.get(projectId);
    if (!kept)
      shelves.set(
        projectId,
        (kept = new KeptShelf(accountId => join(workspace.folders.data, 'accounts', accountId, 'projects', projectId))),
      );
    return kept;
  };

  /* What git says of a project as one account is told it, from the state and the account's changelists as they are.
     Nothing is waited for here, so what is told is of one moment, with the revision of that moment. */
  const built = (opened: Opened, account: Account, kept: Lists, state: RootRead): Snapshot => {
    const { disk } = opened;
    prune(kept, new Set(state.changed.filter(file => file.state !== ChangeState.UNVERSIONED).map(file => file.path)));
    const groups = new Map<Node, FileInit[]>();
    const items = new Map<string, ChangeState>();
    for (const change of state.changed) {
      const owner = ownerOf(disk, change.path);
      const files = groups.get(owner) ?? [];
      groups.set(owner, files);
      files.push({
        path: inOwner(owner, change.path),
        state: change.state,
        changelist: change.state === ChangeState.UNVERSIONED ? '' : listOf(kept, change.path),
        previousPath: change.previous ?? '',
      });
      /* what the Explorer says of an item is the state of its own file: an element that is a file, and the settings
         of one that is a folder */
      if (owner.path === change.path || change.path === (owner.path ? `${owner.path}/` : '') + SETTINGS_FILE)
        items.set(owner.id, change.state);
    }
    return {
      revision: opened.revisions.git,
      people: [account.name],
      changelists: kept.changelists,
      recentMessages: kept.messages,
      items: [...items].map(([itemId, itemState]) => ({ itemId, state: itemState })),
      roots: [
        {
          branch: state.branch,
          detached: state.detached,
          upstream: state.upstream,
          ahead: state.ahead,
          behind: state.behind,
          operation: state.operation,
          fetched: state.fetched,
          unavailable: state.unavailable,
          lastMessage: state.lastMessage,
          refs: state.refs.map(ref => ({ name: ref.name, label: ref.label, kind: ref.kind, hash: ref.hash })),
          changes: [...groups]
            .sort(([a], [b]) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
            .map(([owner, files]) => ({ itemId: owner.id, files })),
        },
      ],
    };
  };
  /* The state is taken last, after everything else that is waited for: a state that was read while the levels were,
     and is another by now, would otherwise be told as the newest. */
  const snapshot = async (opened: Opened, account: Account): Promise<Snapshot> => {
    const [kept] = await Promise.all([listsOf(opened.disk.id).of(account.id), opened.disk.levelsRead()]);
    return built(opened, account, kept, await opened.git.state());
  };
  /* Tells every window that has the project open what git says now, each as its account is told it. Two that tell at
     the same time tell in the order of what they tell: the revision goes up at the moment the state is taken, and
     what is told is built and sent without waiting for anything after it. */
  const tell = async (opened: Opened, call: Call = NOBODY): Promise<void> => {
    const { disk } = opened;
    const ids = new Set<string>();
    server.connections(connection => {
      if (connection.account && connection.holds(disk.id, disk.root.id)) ids.add(connection.account);
    });
    const accounts = [...ids].flatMap(id => workspace.accounts.byId(id) ?? []);
    const kept = new Map<string, Lists>();
    for (const account of accounts) kept.set(account.id, await listsOf(disk.id).of(account.id));
    await disk.levelsRead();
    const state = await opened.git.state();
    opened.revisions.git++;
    const told = new Map(accounts.map(account => [account.id, built(opened, account, kept.get(account.id)!, state)]));
    server.emit('Git', disk.id, opened.revisions.git, call, GitSnapshotSchema, connection =>
      connection.holds(disk.id, disk.root.id) ? (told.get(connection.account) ?? null) : null,
    );
  };
  workspace.opened.gitChanged = opened => void tell(opened).catch(() => undefined);

  const project = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);
  /* the one repository a project has until a linked one is a root of its own */
  const own = (root: string): void => {
    if (root) throw new Refused('unknown', 'That repository is not one of this project.');
  };
  /* the state as it is now, of a repository git can be asked of */
  const now = async (opened: Opened): Promise<RootRead> => {
    const state = await opened.git.refresh(false);
    if (state.unavailable) throw new Refused('unavailable', state.unavailable);
    return state;
  };
  /* the changes a page names, each as it is now: one that is no longer a change is refused */
  const named = (disk: DiskProject, state: RootRead, files: readonly FileRef[]): Changed[] => {
    const changed = new Map(state.changed.map(change => [change.path, change]));
    const found = new Map<string, Changed>();
    for (const file of files) {
      const path = pathOf(disk, file);
      const change = changed.get(path);
      if (!change) throw new Refused('gone', `${path} is not changed any more.`);
      found.set(path, change);
    }
    return [...found.values()];
  };
  /* git's own words, where it is git that refused */
  const byGit = async <T>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof GitRefused) throw new Refused(error.missing ? 'unavailable' : BY_GIT, error.words);
      throw error;
    }
  };
  const tracked = (state: RootRead): string[] =>
    state.changed.filter(change => change.state !== ChangeState.UNVERSIONED).map(change => change.path);

  /* What is read is asked of git at that moment, which is what "Refresh" asks for: a change no watcher told of shows,
     and every window that has the project open is told of it. */
  server.on(
    Git.method.read,
    async (request, call) => {
      const opened = await project(request, call);
      await opened.git.refresh();
      return snapshot(opened, accountOf(workspace, call));
    },
    true,
  );
  /* the log is read with the views of the log */
  server.on(
    Git.method.log,
    async (request, call) => {
      await project(request, call);
      return {};
    },
    true,
  );

  /* ---- changelists: a person's own, so only what that person is told changes ---- */
  const changeLists = async <T>(
    request: { projectId: string },
    call: Call,
    change: (kept: Parameters<typeof prune>[0], state: RootRead, disk: DiskProject) => T,
  ): Promise<T> => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const state = await opened.git.state();
    const done = await listsOf(opened.disk.id).change(account.id, kept => change(kept, state, opened.disk));
    await tell(opened, call);
    return done;
  };
  server.on(Git.method.addChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => add(kept, request.name, request.active, tracked(state)));
    return {};
  });
  server.on(Git.method.renameChangelist, async (request, call) => {
    await changeLists(request, call, kept => rename(kept, request.id, request.name));
    return {};
  });
  server.on(Git.method.removeChangelist, async (request, call) => {
    await changeLists(request, call, kept => remove(kept, request.id));
    return {};
  });
  server.on(Git.method.setActiveChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => setActive(kept, request.id, tracked(state)));
    return {};
  });
  server.on(Git.method.moveToChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state, disk) =>
      move(
        kept,
        named(disk, state, request.files)
          .filter(change => change.state !== ChangeState.UNVERSIONED)
          .map(change => change.path),
        request.changelist,
      ),
    );
    return {};
  });

  /* ---- commit and rollback ---- */
  server.on(Git.method.commit, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    own(request.root);
    const message = request.message.trim();
    if (!message) throw new Refused('invalid', 'Write a commit message first.');
    if (request.push)
      throw new Refused(NOT_YET, 'This version of the program does not push yet. Commit here, and push in a terminal.');
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (request.amend && !state.head) throw new Refused('invalid', 'There is no commit to amend yet.');
      if (!files.length && !request.amend) throw new Refused('invalid', 'Select at least one file to commit.');
      await byGit(() =>
        commit(git.repository, git.root, files, message, request.amend, join(workspace.folders.data, 'scratch')),
      );
      await listsOf(disk.id).change(account.id, kept => committedWith(kept, message));
      await git.refresh(false);
      await tell(opened, call);
      const where = state.branch ? ` ${request.amend ? 'on' : 'to'} ${state.branch}` : '';
      return {
        message: request.amend
          ? `Amended the last commit${where}`
          : `Committed ${plural(files.length, 'file')}${where}`,
      };
    });
  });
  server.on(Git.method.rollback, async (request, call) => {
    const opened = await project(request, call);
    own(request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (!files.length) throw new Refused('invalid', 'Select at least one file to roll back.');
      const untracked = files.find(file => file.state === ChangeState.UNVERSIONED);
      if (untracked)
        throw new Refused('invalid', `${untracked.path} is not tracked by git: there is nothing to roll back.`);
      const owners = new Set(files.map(file => ownerOf(disk, file.path)));
      await byGit(() => rollback(git.repository, git.root, files, request.deleteAdded));
      /* the files are as the last commit has them: every window is told what that changed in the project */
      await workspace.opened.changed(
        disk.id,
        files.flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])]),
        call,
      );
      await git.refresh(false);
      await tell(opened, call);
      const [only] = owners;
      return {
        message:
          owners.size === 1
            ? `Rolled back local changes in ${only.found.name}`
            : `Rolled back local changes in ${plural(files.length, 'file')}`,
      };
    });
  });

  /* ---- the shelf: a person's own, as the changelists are ---- */
  server.on(
    Git.method.readShelf,
    async (request, call) => {
      const account = accountOf(workspace, call);
      const opened = await project(request, call);
      const shelf = await shelfOf(opened.disk.id).of(account.id);
      return {
        shelved: shelf.shelved.map(one => ({
          id: one.id,
          name: one.name,
          at: one.at,
          deleted: one.deleted,
          files: one.files.map(file => ({ path: file.path, state: file.state })),
        })),
      };
    },
    true,
  );
  server.on(Git.method.shelve, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    own(request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (!files.length) throw new Refused('invalid', 'Select at least one file to shelve.');
      const conflicted = files.find(file => file.state === ChangeState.CONFLICTED);
      if (conflicted)
        throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it before it is shelved.`);
      const kept = shelfOf(disk.id);
      const id = newShortGuid();
      const name = request.name.trim() || 'Changes';
      const shelved = await byGit(() => shelve(git.repository, git.root, files, kept.patches(account.id, id)));
      if (!shelved.length) throw new Refused('invalid', 'There is nothing to shelve in these files.');
      await kept.change(account.id, shelf => {
        shelf.shelved.unshift({ id, name, at: new Date().toISOString(), deleted: false, files: shelved });
      });
      await workspace.opened.changed(
        disk.id,
        shelved.flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])]),
        call,
      );
      await git.refresh(false);
      await tell(opened, call);
      return { message: `Shelved ${plural(shelved.length, 'file')} as ${name}` };
    });
  });
  server.on(Git.method.unshelve, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      await now(opened);
      const kept = shelfOf(disk.id);
      const one = shelvedOf(await kept.of(account.id), request.id);
      const asked = request.paths.length ? one.files.filter(file => request.paths.includes(file.path)) : one.files;
      if (!asked.length) throw new Refused('invalid', 'Select at least one file to unshelve.');
      const lists = await listsOf(disk.id).of(account.id);
      if (request.changelist && !lists.changelists.some(list => list.id === request.changelist))
        throw new Refused('unknown', 'That changelist is not there any more.');
      const done = await byGit(() => unshelve(git.repository, kept.patches(account.id, one.id), asked));
      /* nothing came back: git's words of the first file say why */
      if (!done.applied.length) throw new Refused(BY_GIT, done.failed[0]?.words ?? 'Nothing was unshelved.');
      const paths = done.applied.map(file => file.path);
      if (request.changelist) await listsOf(disk.id).change(account.id, kept => move(kept, paths, request.changelist));
      if (request.remove) {
        const left = one.files.filter(file => !done.applied.includes(file));
        await kept.change(account.id, shelf => {
          const now = shelvedOf(shelf, one.id);
          /* a shelved change that came back whole is listed as deleted, with its files, so that it can be restored */
          if (left.length) now.files = left;
          else now.deleted = true;
        });
        if (left.length)
          await kept.forget(
            account.id,
            one.id,
            done.applied.map(file => file.patch),
          );
      }
      await workspace.opened.changed(
        disk.id,
        done.applied.flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])]),
        call,
      );
      await git.refresh(false);
      await tell(opened, call);
      const conflicts = done.conflicts.length
        ? `, with conflicts in ${done.conflicts.map(file => file.path).join(', ')}`
        : '';
      const failed = done.failed.length
        ? `. ${plural(done.failed.length, 'file')} could not be brought back and ${done.failed.length === 1 ? 'stays' : 'stay'} on the shelf: ${done.failed[0].words}`
        : '';
      return { message: `Unshelved ${plural(done.applied.length, 'file')}${conflicts}${failed}` };
    });
  });
  /* "Delete…": a shelved change is listed as deleted first, and deleted for good from there */
  server.on(Git.method.dropShelved, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const kept = shelfOf(opened.disk.id);
    const forGood = await kept.change(account.id, shelf => {
      const one = shelvedOf(shelf, request.id);
      if (!one.deleted) {
        one.deleted = true;
        return false;
      }
      shelf.shelved = shelf.shelved.filter(other => other !== one);
      return true;
    });
    if (forGood) await kept.forget(account.id, request.id);
    return {};
  });
  server.on(Git.method.restoreShelved, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await shelfOf(opened.disk.id).change(account.id, shelf => {
      shelvedOf(shelf, request.id).deleted = false;
    });
    return {};
  });

  /* what the views that are not built yet will ask */
  const notYet = (): never => {
    throw new Refused(NOT_YET, 'This is not offered here yet.');
  };
  const answered = new Set<unknown>([
    Git.method.read,
    Git.method.log,
    Git.method.addChangelist,
    Git.method.renameChangelist,
    Git.method.removeChangelist,
    Git.method.setActiveChangelist,
    Git.method.moveToChangelist,
    Git.method.commit,
    Git.method.rollback,
    Git.method.shelve,
    Git.method.readShelf,
    Git.method.unshelve,
    Git.method.dropShelved,
    Git.method.restoreShelved,
  ]);
  for (const method of Object.values(Git.method))
    if (!answered.has(method)) server.on(method as typeof Git.method.abort, notYet);
}
