/* The calls of the Git store: the state of the project's repository, its log a part at a time, the changelists,
   committing, rolling back, the shelf, pushing, updating, fetching, and what git ignores. What it answers is what the
   example draws: there is no repository behind it. */
import { clone, create } from '@bufbuild/protobuf';
import { Refused, methodName } from '../../../backend';
import { PROTECTED_BRANCHES, RECENT_MESSAGES, REJECTED } from '../../../changes';
import {
  ChangedFileSchema,
  ChangeGroupSchema,
  ChangelistSchema,
  ChangeState,
  CommitFileSchema,
  Git,
  GitCommitSchema,
  GitRefSchema,
  IgnoredFileSchema,
  RefKind,
  UpdateHow,
  type ChangeGroup,
  type GitCommit,
  type GitRoot,
} from '../../../gen/adp/storage/v1/git_pb';
import { KeptShelvedSchema, type KeptShelved } from '../../../gen/adp/storage/v1/kept_pb';
import { newGitHash, newShortGuid } from '../../../ids';
import { plural } from '../../../text';
import type { ProjectState, World } from './core';
import {
  activeChangelist,
  filesOf,
  gitNow,
  gitOf,
  itemOf,
  kindOf,
  ownRoot,
  pathOf,
  sealHistory,
  tellGit,
} from './project';

/* how many commits a part of the log holds where nobody says */
const PART = 200;

const refOf = (root: GitRoot, name: string) => root.refs.find(ref => ref.name === name);
/* a new commit on top of the log, with the branch moved to it */
function commitOnTop(
  state: ProjectState,
  message: string,
  parents: string[],
  touched: { itemId: string; state: ChangeState }[] = [],
): GitCommit {
  const root = ownRoot(state);
  const commit = create(GitCommitSchema, {
    hash: newGitHash(),
    lane: 0,
    parents,
    message,
    author: state.kept.git!.people[0] ?? '',
    at: new Date().toISOString(),
    touched,
  });
  state.kept.log.unshift(commit);
  const head = refOf(root, root.branch);
  if (head) head.hash = commit.hash;
  return commit;
}
/* the commits a commit has behind it, itself included */
function behind(log: readonly GitCommit[], hash: string): Set<string> {
  const byHash = new Map(log.map(commit => [commit.hash, commit]));
  const reached = new Set<string>();
  const follow = (one: string): void => {
    const commit = byHash.get(one);
    if (!commit || reached.has(one)) return;
    reached.add(one);
    commit.parents.forEach(follow);
  };
  follow(hash);
  return reached;
}
/* the commits one commit has behind it and another has not, the newest first, as the log has them */
function without(log: readonly GitCommit[], has: string, hasNot: string): GitCommit[] {
  const [within, out] = [behind(log, has), behind(log, hasNot)];
  return log.filter(commit => within.has(commit.hash) && !out.has(commit.hash));
}
const named = (given: string): string => {
  const name = given.trim();
  if (!name) throw new Refused('invalid', 'A changelist needs a name.');
  return name;
};

export function serveGit(world: World): void {
  /* the one repository an example has */
  const own = (state: ProjectState, root: string): GitRoot => {
    if (root) throw new Refused('unknown', 'That repository is not one of this project.');
    return ownRoot(state);
  };
  const listOf = (state: ProjectState, id: string) => {
    const list = state.kept.git!.changelists.find(one => one.id === id);
    if (!list) throw new Refused('gone', 'That changelist is no longer there.');
    return list;
  };
  const nameFree = (state: ProjectState, name: string, but = ''): void => {
    if (state.kept.git!.changelists.some(list => list.id !== but && list.name.toLowerCase() === name.toLowerCase()))
      throw new Refused('taken', `There is a changelist called ${name} already.`);
  };

  world.on(Git.method.read, state => gitNow(state));

  world.on(Git.method.log, (state, request) => {
    own(state, request.root);
    const root = ownRoot(state);
    const text = request.text.trim().toLowerCase();
    const author = request.author.trim().toLowerCase();
    const within = request.branch ? behind(state.kept.log, refOf(root, request.branch)?.hash ?? '') : null;
    const found = state.kept.log.filter(
      commit =>
        (!within || within.has(commit.hash)) &&
        (!author || commit.author.toLowerCase().includes(author)) &&
        (!text || commit.message.toLowerCase().includes(text) || commit.hash.startsWith(text)) &&
        (!request.file?.itemId || commit.touched.some(touched => touched.itemId === request.file!.itemId)),
    );
    const from = Number(request.after) || 0;
    const to = from + (request.limit || PART);
    return { commits: found.slice(from, to), next: to < found.length ? String(to) : '' };
  });

  world.on(Git.method.addChangelist, (state, request, call) => {
    const git = state.kept.git!;
    const name = named(request.name);
    nameFree(state, name);
    if (request.active) for (const list of git.changelists) list.active = false;
    git.changelists.push(create(ChangelistSchema, { id: newShortGuid(), name, active: request.active }));
    tellGit(world, state, call);
    return {};
  });
  world.on(Git.method.renameChangelist, (state, request, call) => {
    const list = listOf(state, request.id);
    const name = named(request.name);
    nameFree(state, name, list.id);
    list.name = name;
    tellGit(world, state, call);
    return {};
  });
  /* the active changelist stays, as every change has to be in one; the files of one that goes are in the active one */
  world.on(Git.method.removeChangelist, (state, request, call) => {
    const git = state.kept.git!;
    const list = listOf(state, request.id);
    if (list.active)
      throw new Refused('invalid', `${list.name} is the active changelist. Set another one active first.`);
    const active = activeChangelist(state);
    for (const root of git.roots)
      for (const group of root.changes)
        for (const file of group.files) if (file.changelist === list.id) file.changelist = active;
    git.changelists = git.changelists.filter(one => one !== list);
    tellGit(world, state, call);
    return {};
  });
  world.on(Git.method.setActiveChangelist, (state, request, call) => {
    const list = listOf(state, request.id);
    for (const one of state.kept.git!.changelists) one.active = one === list;
    tellGit(world, state, call);
    return {};
  });
  world.on(Git.method.moveToChangelist, (state, request, call) => {
    const list = listOf(state, request.changelist);
    for (const group of ownRoot(state).changes)
      for (const file of group.files)
        if (
          file.state !== ChangeState.UNVERSIONED &&
          request.files.some(named => named.itemId === group.itemId && named.path === file.path)
        )
          file.changelist = list.id;
    tellGit(world, state, call);
    return {};
  });

  world.on(Git.method.commit, (state, request, call) => {
    const git = state.kept.git!;
    const root = own(state, request.root);
    const message = request.message.trim();
    if (!message) throw new Refused('invalid', 'Write a commit message first.');
    const chosen = (itemId: string, path: string): boolean =>
      request.files.some(file => file.itemId === itemId && file.path === path);
    const touched: { itemId: string; state: ChangeState }[] = [];
    let count = 0;
    for (const group of root.changes) {
      const taken = group.files.filter(file => chosen(group.itemId, file.path));
      if (!taken.length) continue;
      count += taken.length;
      touched.push({ itemId: group.itemId, state: taken[0].state });
      group.files = group.files.filter(file => !taken.includes(file));
      /* an item with nothing left to commit is unchanged again */
      if (!group.files.length) {
        const tracked = git.items.find(item => item.itemId === group.itemId);
        if (tracked) tracked.state = ChangeState.UNSPECIFIED;
      }
    }
    /* a commit that is amended may change the message alone */
    const last = state.kept.log.find(commit => commit.hash === refOf(root, root.branch)?.hash);
    if (!count && !(request.amend && last)) throw new Refused('invalid', 'Select at least one file to commit.');
    root.changes = root.changes.filter(change => change.files.length);
    if (request.amend && last) {
      /* the last commit is another one from now on, with what it had and what is taken now */
      state.kept.log = state.kept.log.filter(commit => commit !== last);
      const before = last.touched.filter(was => !touched.some(now => now.itemId === was.itemId));
      commitOnTop(state, message, last.parents, [...before, ...touched]);
    } else {
      commitOnTop(state, message, [refOf(root, root.branch)?.hash ?? ''].filter(Boolean), touched);
      root.ahead++;
    }
    git.recentMessages = [message, ...git.recentMessages.filter(recent => recent !== message)].slice(
      0,
      RECENT_MESSAGES,
    );
    if (request.push) {
      const up = refOf(root, root.upstream);
      if (up) up.hash = refOf(root, root.branch)!.hash;
      root.ahead = 0;
    }
    sealHistory(world, state, call);
    tellGit(world, state, call);
    const what = request.amend && last ? 'Amended the last commit' : `Committed ${count} files`;
    return {
      message: `${what}${request.amend && last ? ' on' : ' to'} ${root.branch}${request.push ? ' and pushed to origin' : ''}`,
    };
  });

  /* Takes the commits of the upstream branch in, as "Update Project" asks: merged, with a merge commit on top of the
     log where the branch has commits of its own; with those commits made again on top of what came in; or, as "Reset
     to the Remote Branch", with the branch as the remote has it. What is changed and not committed stays as it is:
     there is no file here it would have to be taken out of. */
  world.on(Git.method.update, (state, request, call) => {
    const root = own(state, request.root);
    const [head, theirs] = [refOf(root, root.branch), refOf(root, root.upstream)];
    if (!head || !theirs)
      throw new Refused(
        'no-upstream',
        `${root.branch} follows no branch of a remote, so there is nothing to update it from. Push it, and it follows the branch the push makes.`,
        'Push…',
        methodName(Git.method.push),
      );
    const incoming = without(state.kept.log, theirs.hash, head.hash);
    const mine = without(state.kept.log, head.hash, theirs.hash);
    const gone = request.how === UpdateHow.RESET ? mine.length : 0;
    if (!incoming.length && !gone) {
      root.behind = 0;
      return { message: 'All files are up to date' };
    }
    /* the commits that are the branch's own and are no longer behind it are no longer in the log, unless another
       branch or a tag has them */
    const moved = (to: string): void => {
      head.hash = to;
      const reached = new Set(root.refs.flatMap(ref => [...behind(state.kept.log, ref.hash)]));
      state.kept.log = state.kept.log.filter(commit => !mine.includes(commit) || reached.has(commit.hash));
      /* what came in is the branch's own line from now on */
      for (const commit of incoming) commit.lane = 0;
    };
    if (request.how === UpdateHow.RESET) {
      moved(theirs.hash);
      root.ahead = 0;
    } else if (request.how === UpdateHow.REBASE || !mine.length) {
      /* the oldest first; a merge commit among them is left out, as what it merged is behind them now */
      const again = mine.filter(commit => commit.parents.length < 2).reverse();
      moved(theirs.hash);
      for (const commit of again) {
        const made = clone(GitCommitSchema, commit);
        made.hash = newGitHash();
        made.parents = [head.hash];
        made.lane = 0;
        state.kept.log.unshift(made);
        head.hash = made.hash;
      }
      root.ahead = again.length;
    } else {
      commitOnTop(state, `Merge remote-tracking branch '${root.upstream}' into ${root.branch}`, [
        head.hash,
        theirs.hash,
      ]);
      root.ahead++;
    }
    root.behind = 0;
    /* the files that are another now: those of the items the commits that came in touched */
    const files = new Map<string, { path: string; state: ChangeState; itemId: string }>();
    for (const commit of incoming)
      for (const file of touchedFiles(state, commit)) if (!files.has(file.itemId)) files.set(file.itemId, file);
    sealHistory(world, state, call);
    tellGit(world, state, call);
    return {
      message: gone
        ? `${root.branch} is as ${root.upstream} has it: ${plural(gone, 'commit')} that ${gone === 1 ? 'was' : 'were'} not pushed ${gone === 1 ? 'is' : 'are'} gone`
        : files.size
          ? `${plural(files.size, 'file')} updated in ${plural(incoming.length, 'commit')}`
          : `No file of this project is another in ${plural(incoming.length, 'commit')}`,
      files: [...files.values()],
      commits: incoming.map(commit => clone(GitCommitSchema, commit)),
    };
  });

  /* the files a commit changed: the file of each item it touched, by its path from the project's root folder */
  const touchedFiles = (
    state: ProjectState,
    commit: GitCommit,
  ): { path: string; state: ChangeState; itemId: string }[] =>
    commit.touched.flatMap(touched => {
      const item = state.items.get(touched.itemId);
      const [file] = item ? filesOf(world, state, item) : [];
      return item && file ? [{ path: fromRoot(state, item.id, file), state: touched.state, itemId: item.id }] : [];
    });
  /* where a push of the branch that is checked out goes: the branch it follows, or one of its own name on origin */
  const pushing = (root: GitRoot) => {
    const cut = root.upstream.indexOf('/');
    const remote = cut > 0 ? root.upstream.slice(0, cut) : 'origin';
    const branch = cut > 0 ? root.upstream.slice(cut + 1) : root.branch;
    const head = refOf(root, root.branch);
    if (!head) throw new Refused('invalid', 'No branch is checked out: there is nothing to push.');
    return { remote, branch, tracking: `${remote}/${branch}`, head, there: refOf(root, `${remote}/${branch}`) };
  };
  /* "Push Commits": what a push would send, the newest first, each commit with its files */
  world.on(Git.method.outgoing, (state, request) => {
    const root = own(state, request.root);
    const { remote, branch, head, there } = pushing(root);
    const going = there
      ? without(state.kept.log, head.hash, there.hash)
      : state.kept.log.filter(commit => behind(state.kept.log, head.hash).has(commit.hash));
    return {
      branch: root.branch,
      remote,
      remoteBranch: branch,
      newBranch: !there,
      protectedBranch: PROTECTED_BRANCHES.includes(branch),
      commits: going.map(commit => {
        const sent = clone(GitCommitSchema, commit);
        sent.files = touchedFiles(state, commit).map(file => create(CommitFileSchema, file));
        return sent;
      }),
    };
  });
  /* Sends the branch to the one it follows. Where that one has commits the branch has not, the push is rejected,
     unless it writes over: then they are gone from the log, as far as no other branch or tag has them. */
  world.on(Git.method.push, (state, request, call) => {
    const root = own(state, request.root);
    const { branch, tracking, head, there } = pushing(root);
    const force = request.forceWithLease;
    if (force && PROTECTED_BRANCHES.includes(branch))
      throw new Refused('invalid', `${branch} is a protected branch: it is not force pushed.`);
    const mine = there ? without(state.kept.log, head.hash, there.hash) : [];
    const theirs = there ? without(state.kept.log, there.hash, head.hash) : [];
    if (there && !mine.length && !(force && theirs.length)) return { message: 'Everything is up to date' };
    if (theirs.length && !force)
      throw new Refused(
        REJECTED,
        `Push of ${root.branch} was rejected: ${tracking} has ${plural(theirs.length, 'commit')} that ${theirs.length === 1 ? 'is' : 'are'} not here. Remote changes need to be merged before pushing.`,
        'Update Project…',
        methodName(Git.method.update),
      );
    if (there) there.hash = head.hash;
    else {
      root.refs.push(create(GitRefSchema, { name: tracking, label: branch, kind: RefKind.REMOTE, hash: head.hash }));
      root.upstream = tracking;
    }
    if (theirs.length) {
      const reached = new Set(root.refs.flatMap(ref => [...behind(state.kept.log, ref.hash)]));
      state.kept.log = state.kept.log.filter(commit => reached.has(commit.hash));
    }
    root.ahead = 0;
    root.behind = 0;
    sealHistory(world, state, call);
    tellGit(world, state, call);
    return {
      message: force
        ? `Force pushed ${root.branch} to ${tracking}`
        : there
          ? `Pushed ${plural(mine.length, 'commit')} to ${tracking}`
          : `Pushed ${root.branch} to new branch ${tracking}`,
    };
  });

  world.on(Git.method.fetch, (state, request) => {
    own(state, request.root);
    return { message: `Fetched origin. Nothing new since ${world.seed.sinceFetch}.` };
  });

  /* The files that are named are unchanged again; an item none of whose files is changed any more is so too. A file
     that was added is no change any more whether its local copy is deleted or not: there is no file on a disk here. */
  world.on(Git.method.rollback, (state, request, call) => {
    const git = state.kept.git!;
    const root = own(state, request.root);
    const named = (itemId: string, path: string): boolean =>
      request.files.some(file => file.itemId === itemId && file.path === path);
    const items = new Set<string>();
    let count = 0;
    for (const group of root.changes) {
      const before = group.files.length;
      group.files = group.files.filter(file => !named(group.itemId, file.path));
      if (group.files.length === before) continue;
      count += before - group.files.length;
      items.add(group.itemId);
      if (!group.files.length) {
        const tracked = git.items.find(item => item.itemId === group.itemId);
        if (tracked) tracked.state = ChangeState.UNSPECIFIED;
      }
    }
    if (!count) throw new Refused('invalid', 'Select at least one file to roll back.');
    root.changes = root.changes.filter(change => change.files.length);
    tellGit(world, state, call);
    const [only] = items;
    return {
      message:
        items.size === 1
          ? 'Rolled back local changes in ' + itemOf(state, only).name
          : `Rolled back local changes in ${count} files`,
    };
  });

  world.on(Git.method.setIgnored, (state, request, call) => {
    const git = state.kept.git!;
    itemOf(state, request.ownerId);
    git.ignored = git.ignored.filter(file => !(file.ownerId === request.ownerId && file.path === request.path));
    git.ignored.push(
      create(IgnoredFileSchema, { ownerId: request.ownerId, path: request.path, ignored: request.ignored }),
    );
    tellGit(world, state, call);
    return {};
  });

  /* ---- The shelf: changes that are set aside under a name. There is no file here whose text goes back to what the
     last commit has: what is shelved is no change any more, and is one again when it comes back. ---- */
  const shelvedOf = (state: ProjectState, id: string): KeptShelved => {
    const found = state.kept.shelf.find(one => one.shelved?.id === id);
    if (!found) throw new Refused('unknown', 'That shelved change is not on the shelf any more.');
    return found;
  };
  /* where a file of an item is, from the project's root folder */
  const fromRoot = (state: ProjectState, itemId: string, path: string): string => {
    const item = state.items.get(itemId);
    if (!item) return path;
    const at = pathOf(world, state, item);
    const kind = kindOf(world, item);
    /* an item that is a folder has its files in it; one that is a file, or is kept inside one, is beside them */
    const folder =
      !kind.storedInside && (kind.storedFiles.length || item.container)
        ? at
        : at.slice(0, Math.max(at.lastIndexOf('/'), 0));
    const whole = folder ? `${folder}/${path}` : path;
    const root = state.kept.solution!.path + '/';
    return whole.startsWith(root) ? whole.slice(root.length) : whole;
  };
  /* a file git does not track is shelved as an added one, and comes back as that */
  const shelvedAs = (state: ChangeState): ChangeState =>
    state === ChangeState.UNVERSIONED ? ChangeState.ADDED : state;
  world.on(Git.method.readShelf, state => ({ shelved: state.kept.shelf.map(one => one.shelved!) }));
  world.on(Git.method.shelve, (state, request, call) => {
    const git = state.kept.git!;
    const root = own(state, request.root);
    const asked = (itemId: string, path: string): boolean =>
      request.files.some(file => file.itemId === itemId && file.path === path);
    const taken = root.changes.flatMap(group => group.files.filter(file => asked(group.itemId, file.path)));
    if (!taken.length) throw new Refused('invalid', 'Select at least one file to shelve.');
    const conflicted = taken.find(file => file.state === ChangeState.CONFLICTED);
    if (conflicted) throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it before it is shelved.`);
    const changes: ChangeGroup[] = [];
    for (const group of root.changes) {
      const files = group.files.filter(file => taken.includes(file));
      if (!files.length) continue;
      changes.push(create(ChangeGroupSchema, { itemId: group.itemId, files }));
      group.files = group.files.filter(file => !files.includes(file));
      /* an item with nothing left that is changed is unchanged again */
      if (!group.files.length) {
        const tracked = git.items.find(item => item.itemId === group.itemId);
        if (tracked) tracked.state = ChangeState.UNSPECIFIED;
      }
    }
    root.changes = root.changes.filter(change => change.files.length);
    const name = request.name.trim() || 'Changes';
    const files = changes.flatMap(group =>
      group.files.map(file => ({ path: fromRoot(state, group.itemId, file.path), state: shelvedAs(file.state) })),
    );
    state.kept.shelf.unshift(
      create(KeptShelvedSchema, {
        shelved: { id: newShortGuid(), name, at: new Date().toISOString(), files },
        changes,
      }),
    );
    tellGit(world, state, call);
    return { message: `Shelved ${plural(files.length, 'file')} as ${name}` };
  });
  /* The files that are named are changes again, in the changelist that is named or in the active one. A file whose
     item is no longer there cannot come back, and stays on the shelf. */
  world.on(Git.method.unshelve, (state, request, call) => {
    const root = ownRoot(state);
    const kept = shelvedOf(state, request.id);
    const one = kept.shelved!;
    /* each file with the item it is of, in the order the shelved change lists its files */
    const every = kept.changes.flatMap(group => group.files.map(file => ({ itemId: group.itemId, file })));
    const asked = every
      .map((_, at) => at)
      .filter(at => !request.paths.length || request.paths.includes(one.files[at]?.path ?? ''));
    if (!asked.length) throw new Refused('invalid', 'Select at least one file to unshelve.');
    const list = request.changelist ? listOf(state, request.changelist).id : activeChangelist(state);
    const applied = asked.filter(at => state.items.has(every[at].itemId));
    const failed = asked.length - applied.length;
    if (!applied.length) throw new Refused('gone', 'The item these changes are of is no longer there.');
    for (const at of applied) {
      const { itemId, file } = every[at];
      let group = root.changes.find(change => change.itemId === itemId);
      if (!group) {
        group = create(ChangeGroupSchema, { itemId });
        root.changes.push(group);
      }
      const as = shelvedAs(file.state);
      const there = group.files.find(other => other.path === file.path);
      if (there) Object.assign(there, { state: shelvedAs(there.state), changelist: list });
      else
        group.files.push(
          create(ChangedFileSchema, { path: file.path, state: as, changelist: list, previousPath: file.previousPath }),
        );
      const tracked = gitOf(state, itemOf(state, itemId));
      if (tracked.state === ChangeState.UNSPECIFIED) tracked.state = as;
    }
    if (request.remove) {
      /* a shelved change that came back whole is listed as deleted, with its files, so that it can be restored */
      if (applied.length === every.length) one.deleted = true;
      else {
        const gone = new Set(applied.map(at => every[at].file));
        one.files = one.files.filter((_, at) => !applied.includes(at));
        for (const group of kept.changes) group.files = group.files.filter(file => !gone.has(file));
        kept.changes = kept.changes.filter(group => group.files.length);
      }
    }
    tellGit(world, state, call);
    const stays = failed
      ? `. ${plural(failed, 'file')} could not be brought back and ${failed === 1 ? 'stays' : 'stay'} on the shelf: the item ${failed === 1 ? 'it is' : 'they are'} of is no longer there`
      : '';
    return { message: `Unshelved ${plural(applied.length, 'file')}${stays}` };
  });
  /* "Delete…": a shelved change is listed as deleted first, and deleted for good from there */
  world.on(Git.method.dropShelved, (state, request) => {
    const kept = shelvedOf(state, request.id);
    if (kept.shelved!.deleted) state.kept.shelf = state.kept.shelf.filter(one => one !== kept);
    else kept.shelved!.deleted = true;
    world.server.changed.add(state.id);
    return {};
  });
  world.on(Git.method.restoreShelved, (state, request) => {
    shelvedOf(state, request.id).shelved!.deleted = false;
    world.server.changed.add(state.id);
    return {};
  });

  /* what the views that are not built yet will ask */
  const notYet = (): never => {
    throw new Refused('not-yet', 'This is not offered here yet.');
  };
  for (const method of [
    Git.method.readCommit,
    Git.method.diff,
    Git.method.fileHistory,
    Git.method.annotate,
    Git.method.createBranch,
    Git.method.checkout,
    Git.method.renameBranch,
    Git.method.deleteBranch,
    Git.method.merge,
    Git.method.rebase,
    Git.method.compare,
    Git.method.cherryPick,
    Git.method.revert,
    Git.method.reset,
    Git.method.conflict,
    Git.method.resolve,
    Git.method.acceptYours,
    Git.method.acceptTheirs,
    Git.method.continue,
    Git.method.abort,
  ])
    world.server.on(method as typeof Git.method.abort, notYet);
}
