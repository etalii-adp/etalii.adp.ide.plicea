/* What the Git store reads of a repository, kept until something changed. */
import {
  type Account,
  type Call,
  type DiskProject,
  type Node,
  type Opened,
  type Workspace,
  conflictedIn,
  inTurn,
} from '../host';
import {
  BY_GIT,
  type CommitFileInit,
  type FileInit,
  type GitBase,
  type GitRoot,
  type LinkedRemotes,
  type LinkedRoot,
  NOBODY,
  type Snapshot,
  fileOf,
  ignoredOf,
  inOwner,
  ownerOf,
  pathOf,
  tracked,
} from '../context';
import {
  type Changed,
  type FileRead,
  GitRefused,
  type Kept,
  KeptLists,
  KeptShelf,
  type Lists,
  type RootRead,
  listOf,
  prune,
  remotesKept,
  remotesOf,
} from '../../../../../ide/ide-git/0.0.1/service/public';
import { join } from 'node:path';
import { files } from '../../../../../ide/ide-io/0.0.1/service/public';
import { present } from '../../../../../../core/platform/present';
import {
  ChangeState,
  type FileRef,
  GitSnapshotSchema,
  RefKind,
} from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { RECENT_BRANCHES, Refused, SETTINGS_FILE } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { ignored } from '../../../../../../core/log';
import { textOrder } from '../../../../../../core/platform/texts/order';

/* What every part of the git service shares: the changelists of each account, the project a call is for, and how
   what git says is told to every window. */
export function gitContext(workspace: Workspace): GitBase {
  const { server } = workspace;
  const lists = new Map<string, KeptLists>();
  /* the changelists of the accounts of a project, each kept in the account's own folder of the data folder */
  const listsOf = (projectId: string): KeptLists => {
    let kept = lists.get(projectId);
    if (!kept) {
      lists.set(
        projectId,
        (kept = new KeptLists(accountId =>
          join(workspace.folders.data, 'accounts', accountId, 'projects', projectId, 'changelists.yaml'),
        )),
      );
    }
    return kept;
  };
  const shelves = new Map<string, KeptShelf>();
  /* the shelf of the accounts of a project, each kept in the account's own folder of the data folder as well */
  const shelfOf = (projectId: string): KeptShelf => {
    let kept = shelves.get(projectId);
    if (!kept) {
      shelves.set(
        projectId,
        (kept = new KeptShelf(accountId => join(workspace.folders.data, 'accounts', accountId, 'projects', projectId))),
      );
    }
    return kept;
  };

  /* What git says of a project as one account is told it, from the state and the account's changelists as they are.
     Nothing is waited for here, so what is told is of one moment, with the revision of that moment. */
  /* where each linked repository is, and where it goes (spec 106, FR-010): a repository a link names by its address
     goes there; one that is a folder of this computer goes where that repository's remotes say, which are kept as a
     root's are. By the id of the link. */
  const linkedKept = new Map<string, Kept>();
  const linkedRemotes = async (opened: Opened): Promise<LinkedRemotes> => {
    const found: LinkedRemotes = new Map();
    for (const { link, followed } of opened.disk.linkedRoots()) {
      const repository = followed.repository;
      const local = await workspace
        .localPathOf(repository, opened.git.repository)
        .catch(ignored('git-storage/git-context'));
      if (!local) {
        found.set(link.id, { repository, remotes: [{ name: 'origin', address: repository }] });
        continue;
      }
      let kept = linkedKept.get(local);
      if (!kept) {
        linkedKept.set(local, (kept = {}));
      }
      const remotes = (await remotesKept(local, kept)).map(({ name, address }) => ({ name, address }));
      /* a link into the project's own repository goes where the project goes, which the project's own root says */
      const ours = kept.folders?.top === (await files.real(opened.git.repository).catch(() => opened.git.repository));
      found.set(link.id, { repository: ours ? '' : local, remotes });
    }
    return found;
  };
  const built = (
    opened: Opened,
    account: Account,
    kept: Lists,
    states: ReadonlyMap<string, RootRead>,
    linked: LinkedRemotes = new Map(),
  ): Snapshot => {
    const { disk } = opened;
    const state = present(states.get(''), "states.get('')");
    const all = [...states.values()];
    /* a file that is no longer changed is in no changelist; a state that was read before the program changed the
       repository does not say so, as what it brought back since is changed again and has its changelist */
    if ([...states].every(([id, one]) => rootOf(opened, id)?.isNow(one))) {
      prune(kept, new Set(all.flatMap(tracked)));
    }
    /* the changes of each root, by the item each is of */
    const grouped = new Map([...states.keys()].map(id => [id, new Map<Node, FileInit[]>()]));
    const items = new Map<string, ChangeState>();
    for (const [id, change] of [...states].flatMap(([one, { changed }]) => changed.map(file => [one, file] as const))) {
      const owner = ownerOf(disk, change.path);
      const groups = present(grouped.get(id), 'grouped.get(id)');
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
      const own = inOwner(owner, change.path);
      if (owner.path === change.path || own === SETTINGS_FILE || own === `./${SETTINGS_FILE}`) {
        items.set(owner.id, change.state);
      }
    }
    const toldRoot = (id: string, state: RootRead) => ({
      branch: state.branch,
      detached: state.detached,
      upstream: state.upstream,
      ahead: state.ahead,
      behind: state.behind,
      operation: state.operation,
      fetched: state.fetched,
      unavailable: state.unavailable,
      lastMessage: state.lastMessage,
      remotes: remotesOf(state),
      refs: state.refs.map(ref => ({
        name: ref.name,
        label: ref.label,
        kind: ref.kind,
        hash: ref.hash,
        upstream: ref.upstream,
        ahead: ref.ahead,
        behind: ref.behind,
      })),
      recent: kept.branches
        .filter(
          branch =>
            branch !== state.branch && state.refs.some(ref => ref.kind === RefKind.LOCAL && ref.name === branch),
        )
        .slice(0, RECENT_BRANCHES),
      changes: [...(grouped.get(id) ?? [])]
        .sort(([a], [b]) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
        .map(([owner, files]) => ({ itemId: owner.id, files })),
    });
    return {
      revision: opened.revisions.git,
      people: [account.name],
      changelists: kept.changelists,
      recentMessages: kept.messages,
      gitMissing: state.gitMissing ?? '',
      items: [...items].map(([itemId, itemState]) => ({ itemId, state: itemState })),
      ignored: all.flatMap(one => ignoredOf(disk, one)),
      roots: [
        toldRoot('', state),
        /* each repository a link reads from a clone the program keeps is a root of its own, at the branch or the tag
           the link follows, and read-only (FR-041) */
        ...disk.linkedRoots().map(({ link, followed }) => ({
          id: link.id,
          name: link.found.name,
          branch: followed.tag ? '' : followed.ref,
          detached: followed.tag ? followed.ref : '',
          readOnly: true,
          repository: linked.get(link.id)?.repository ?? '',
          remotes: linked.get(link.id)?.remotes ?? [],
          refs: followed.heads.map(head => ({
            name: head.name,
            label: head.name,
            kind: head.tag ? RefKind.TAG : RefKind.LOCAL,
            hash: head.hash,
          })),
        })),
        /* and so is the one of a folder a link reads as it is checked out, which is changed and committed here */
        ...disk.ownRoots().flatMap(({ link, followed }) => {
          const one = states.get(link.id);
          return one
            ? [
                {
                  id: link.id,
                  name: link.found.name,
                  repository: followed.tree === opened.git.repository ? '' : followed.tree,
                  ...toldRoot(link.id, one),
                },
              ]
            : [];
        }),
      ],
    };
  };
  /* The levels know the files git names. git says of a file a terminal made or deleted a moment ago before the
     watcher of the folder says so: such a file would be told under the folder it is in and then, a moment later,
     under the item it is, and a page that was asked something of it in between would name a file that is of another
     item by then. So the folders of the changed files that are no item, and of the deleted ones that still are one,
     are read again before anything is said, and the windows are told of the items first. Once for a file while it
     stays changed: a file of an element that is kept as a folder is no item at any time. One at a time for a
     project: whoever asks while a folder is read again for a file waits for that, and does not take the file, which
     is asked for already, for one the levels know. */
  /* what git says of a root: the project's own, by an empty id, or that of a link that is changed here */
  const rootOf = (opened: Opened, id: string): GitRoot | undefined => (id ? opened.roots.get(id) : opened.git);
  /* the state of every root whose files are changed here, by its id */
  const statesOf = async (opened: Opened): Promise<Map<string, RootRead>> => {
    const ids = ['', ...opened.disk.ownRoots().map(({ link }) => link.id)];
    const read = await Promise.all(ids.map(async id => [id, await rootOf(opened, id)?.state()] as const));
    return new Map(read.flatMap(([id, state]) => (state ? [[id, state] as const] : [])));
  };
  /* A command reads the root it was for again, and the other roots in that repository, as the folders beside a project
     that its links lead to, are another by it as well: they are read before anything is told, so that one telling says
     it of all of them, where a page would otherwise be told twice and read the log as often. */
  const upToDate = async (opened: Opened): Promise<void> => {
    await Promise.all(
      [opened.git, ...opened.roots.values()].map(async root => {
        if (!root.isNow(await root.state())) {
          await root.refresh(false);
        }
      }),
    );
  };
  const known = (opened: Opened): Promise<void> =>
    (opened.knowing = opened.knowing.catch(ignored('git/stores/context')).then(() => learnt(opened)));
  const learnt = async (opened: Opened): Promise<void> => {
    const { disk } = opened;
    await disk.levelsRead();
    const changed = [...(await statesOf(opened)).values()].flatMap(state => state.changed);
    const before = opened.asked;
    const unknown = changed
      .filter(change => (change.state === ChangeState.DELETED) === !!disk.at(change.path) && !before.has(change.path))
      .map(change => change.path);
    opened.asked = new Set([...changed.map(change => change.path).filter(path => before.has(path)), ...unknown]);
    if (unknown.length) {
      await workspace.opened.changed(disk.id, unknown, NOBODY, true);
    }
  };
  /* The state is taken last, after everything else that is waited for: a state that was read while the levels were,
     and is another by now, would otherwise be told as the newest. */
  const snapshot = async (opened: Opened, account: Account): Promise<Snapshot> => {
    const [kept, , linked] = await Promise.all([
      listsOf(opened.disk.id).of(account.id),
      known(opened),
      linkedRemotes(opened),
    ]);
    return built(opened, account, kept, await statesOf(opened), linked);
  };
  /* Tells every window that has the project open what git says now, each as its account is told it. Two that tell at
     the same time tell in the order of what they tell: the revision goes up at the moment the state is taken, and
     what is told is built and sent without waiting for anything after it. */
  const tell = async (one: Opened, call: Call = NOBODY): Promise<void> => {
    const opened = one.whole ?? one;
    const { disk } = opened;
    const ids = new Set<string>();
    server.connections(connection => {
      if (connection.account && connection.holds(disk.id, disk.root.id)) {
        ids.add(connection.account);
      }
    });
    const accounts = [...ids].flatMap(id => workspace.accounts.byId(id) ?? []);
    const kept = new Map<string, Lists>();
    for (const account of accounts) {
      kept.set(account.id, await listsOf(disk.id).of(account.id));
    }
    await upToDate(opened);
    await known(opened);
    const linked = await linkedRemotes(opened);
    const states = await statesOf(opened);
    opened.revisions.git++;
    const told = new Map(
      accounts.map(account => [
        account.id,
        built(opened, account, present(kept.get(account.id), 'kept.get(account.id)'), states, linked),
      ]),
    );
    server.emit('Git', disk.id, opened.revisions.git, call, GitSnapshotSchema, connection =>
      connection.holds(disk.id, disk.root.id) ? (told.get(connection.account) ?? null) : null,
    );
    /* a file git has in conflict is an error of the project's files until git has it as resolved (FR-026) */
    const conflicted = [...states.values()].flatMap(conflictedIn).sort(textOrder);
    if (conflicted.join('\n') !== opened.conflicted.join('\n')) {
      opened.conflicted = conflicted;
      await workspace.opened.tellStatus(opened, call);
    }
  };
  /* What git says changed is told in the project's turn, after the command that is being carried out: git sees a
     command's files in the middle of it, as a folder renamed before the .adp that names it is written, and the
     levels read for them then would tell the windows of a hierarchy that never was. */
  workspace.opened.gitChanged = opened => void inTurn(opened, () => tell(opened)).catch(ignored('git/stores/context'));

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
    workspace,
    server,
    lists,
    listsOf,
    shelves,
    shelfOf,
    built,
    statesOf,
    viewOf,
    known,
    learnt,
    snapshot,
    tell,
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
    tracked,
  };
}
