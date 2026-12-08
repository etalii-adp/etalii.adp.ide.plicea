/* The calls of the Git store: the state of the project's repository, its log a part at a time, the changelists,
   committing, rolling back, the shelf, pushing, updating, fetching, and what git ignores. What it answers is what the
   example draws: there is no repository behind it. */
import { clone, create } from '@bufbuild/protobuf';
import { Refused, methodName } from '../../storage/backend';
import { PROTECTED_BRANCHES, RECENT_BRANCHES, RECENT_MESSAGES, REJECTED } from '../../storage/changes';
import {
  ChangedFileSchema,
  ChangeGroupSchema,
  ChangelistSchema,
  ChangeState,
  CommitFileSchema,
  Git,
  GitRemoteSchema,
  GitCommitSchema,
  GitRefSchema,
  IgnoredFileSchema,
  RefKind,
  ResetMode,
  UpdateHow,
  type ChangeGroup,
  type GitCommit,
  type GitRef,
  type GitRoot,
  type FileRef,
} from '../../storage/gen/adp/storage/v1/git_pb';
import { KeptShelvedSchema, type KeptShelved } from '../../storage/gen/adp/storage/v1/kept_pb';
import { newGitHash, newShortGuid } from '../../storage/ids';
import { addressRefusal, remoteNameRefusal } from '../../storage/remotes';
import { plural } from '../../storage/text';
import type { ProjectState, World } from '../../service/backends/common/server/core';
import { serveGitFiles } from './git-file';
import { behind, commitAt, headOf, refOf, without } from '../../service/backends/common/server/graph';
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
} from '../../service/backends/common/server/project';

/* how many commits a part of the log holds where nobody says */
const PART = 200;

/* the code of what git itself refuses, as the program on a real repository has it, and git's own words there */
const BY_GIT = 'git';
/* the commits that are in no log any more, each with the commit it was above: a branch that is made again at one of
   them, as "Restore" asks after a delete, has them back where they were */
const aside = new WeakMap<ProjectState, { commit: GitCommit; below: string }[]>();
/* a new commit on top of the log, with the branch moved to it, or what is checked out where there is no branch */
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
  else root.detached = commit.hash;
  return commit;
}
/* Takes out of the log those of some commits that no branch or tag has behind it any more, nor what is checked out,
   and keeps them aside. */
function forget(state: ProjectState, mine: readonly GitCommit[]): void {
  const root = ownRoot(state);
  const log = state.kept.log;
  const reached = new Set([...root.refs.map(ref => ref.hash), headOf(state, root)].flatMap(at => [...behind(log, at)]));
  const gone = log.filter(commit => mine.includes(commit) && !reached.has(commit.hash));
  if (!gone.length) return;
  const kept = aside.get(state) ?? [];
  for (const commit of gone) kept.push({ commit, below: log[log.indexOf(commit) + 1]?.hash ?? '' });
  aside.set(state, kept);
  state.kept.log = log.filter(commit => !gone.includes(commit));
}
/* Brings the commit of a hash back into the log with what it has behind it, where it was set aside; says whether it
   is there. */
function recall(state: ProjectState, hash: string): boolean {
  const kept = aside.get(state) ?? [];
  if (!kept.some(one => one.commit.hash === hash)) return false;
  const wanted = behind(
    kept.map(one => one.commit),
    hash,
  );
  /* the oldest first, so that each finds the commit it was above */
  for (const one of kept.filter(one => wanted.has(one.commit.hash)).reverse()) {
    const at = state.kept.log.findIndex(commit => commit.hash === one.below);
    state.kept.log.splice(at < 0 ? state.kept.log.length : at, 0, one.commit);
  }
  aside.set(
    state,
    kept.filter(one => !wanted.has(one.commit.hash)),
  );
  return true;
}
/* Makes commits again on top of where a branch is, the oldest first, as a rebase does; a merge commit among them is
   left out, as what it merged is behind them now. Says how many it made. */
function replay(state: ProjectState, head: GitRef, mine: readonly GitCommit[]): number {
  const again = mine.filter(commit => commit.parents.length < 2).reverse();
  for (const commit of again) {
    const made = clone(GitCommitSchema, commit);
    made.hash = newGitHash();
    made.parents = [head.hash];
    made.lane = 0;
    state.kept.log.unshift(made);
    head.hash = made.hash;
  }
  return again.length;
}
/* how far the branch that is checked out is from the one it follows, counted again where the repository has that one */
function counted(state: ProjectState, root: GitRoot): void {
  const [head, up] = [refOf(root, root.branch), refOf(root, root.upstream)];
  if (!head || !up) return;
  root.ahead = without(state.kept.log, head.hash, up.hash).length;
  root.behind = without(state.kept.log, up.hash, head.hash).length;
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
    /* of a branch or a tag, or of a commit, as what is checked out with no branch is named by */
    const within = request.branch ? behind(state.kept.log, commitAt(state, root, request.branch)) : null;
    const since = Date.parse(request.since);
    const found = state.kept.log.filter(
      commit =>
        (!within || within.has(commit.hash)) &&
        (Number.isNaN(since) || Date.parse(commit.at) >= since) &&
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

  /* "Add to VCS": a file git does not track is one that was added, in the active changelist */
  world.on(Git.method.add, (state, request, call) => {
    const root = own(state, request.root);
    const active = activeChangelist(state);
    let count = 0;
    for (const group of root.changes)
      for (const file of group.files)
        if (
          file.state === ChangeState.UNVERSIONED &&
          request.files.some(named => named.itemId === group.itemId && named.path === file.path)
        ) {
          file.state = ChangeState.ADDED;
          file.changelist = active;
          count++;
        }
    if (!count) throw new Refused('invalid', 'Select at least one file that git does not track.');
    tellGit(world, state, call);
    return { message: `Added ${plural(count, 'file')} to git` };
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
    const last = state.kept.log.find(commit => commit.hash === headOf(state, root));
    if (!count && !(request.amend && last)) throw new Refused('invalid', 'Select at least one file to commit.');
    root.changes = root.changes.filter(change => change.files.length);
    if (request.amend && last) {
      /* the last commit is another one from now on, with what it had and what is taken now */
      state.kept.log = state.kept.log.filter(commit => commit !== last);
      const before = last.touched.filter(was => !touched.some(now => now.itemId === was.itemId));
      commitOnTop(state, message, last.parents, [...before, ...touched]);
    } else {
      commitOnTop(state, message, [headOf(state, root)].filter(Boolean), touched);
      /* a branch that follows none, and a commit on no branch, are ahead of nothing */
      if (root.branch && root.upstream) root.ahead++;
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
    const where = root.branch ? `${request.amend && last ? ' on' : ' to'} ${root.branch}` : '';
    return { message: `${what}${where}${request.push ? ' and pushed to origin' : ''}` };
  });

  /* Takes the commits of the upstream branch in, as "Update Project" asks: merged, with a merge commit on top of the
     log where the branch has commits of its own; with those commits made again on top of what came in; or, as "Reset
     to the Remote Branch", with the branch as the remote has it. What is changed and not committed stays as it is:
     there is no file here it would have to be taken out of. */
  world.on(Git.method.update, (state, request, call) => {
    const root = own(state, request.root);
    if (!root.branch) throw new Refused('invalid', 'No branch is checked out: there is nothing to update.');
    const [head, theirs] = [refOf(root, root.branch), refOf(root, root.upstream)];
    if (!head || !theirs)
      throw new Refused(
        'no-upstream',
        `${root.branch} follows no branch of a remote, so there is nothing to update it from. Push it, and it follows the branch the push makes.`,
        'Push',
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
      forget(state, mine);
      /* what came in is the branch's own line from now on */
      for (const commit of incoming) commit.lane = 0;
    };
    if (request.how === UpdateHow.RESET) {
      moved(theirs.hash);
      root.ahead = 0;
    } else if (request.how === UpdateHow.REBASE || !mine.length) {
      moved(theirs.hash);
      root.ahead = replay(state, head, mine);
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
  /* where a push of the branch that is checked out goes: the branch it follows, or one of its own name on origin, or
     on the one remote the repository has where that is not origin */
  const pushing = (root: GitRoot) => {
    const cut = root.upstream.indexOf('/');
    const fallback = root.remotes.some(one => one.name === 'origin') ? 'origin' : (root.remotes[0]?.name ?? 'origin');
    const remote = cut > 0 ? root.upstream.slice(0, cut) : fallback;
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
    /* a repository with no remote defines one first, or is told to (FR-015) */
    if (request.define?.name) {
      const [name, address] = [remoteNamed(request.define.name), addressed(request.define.address)];
      remoteFree(root, name);
      root.remotes.push(create(GitRemoteSchema, { name, address }));
    } else if (!root.remotes.length)
      throw new Refused('invalid', 'This repository has no remote yet: define one to push to.');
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
        'Update Project',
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

  /* The remotes of the example's repository (spec 106): what git would refuse is refused with git's words, and a
     remote's branches and the branches that follow them go with it. */
  const remoteNamed = (given: string): string => {
    const name = given.trim();
    if (!name) throw new Refused('invalid', 'A remote needs a name.');
    const refusal = remoteNameRefusal(name);
    if (refusal) throw new Refused('invalid', refusal);
    return name;
  };
  const addressed = (given: string): string => {
    const address = given.trim();
    if (!address) throw new Refused('invalid', 'A remote needs an address.');
    const refusal = addressRefusal(address);
    if (refusal) throw new Refused('invalid', refusal);
    return address;
  };
  const remoteOf = (root: GitRoot, name: string) => {
    const remote = root.remotes.find(one => one.name === name);
    if (!remote) throw new Refused(BY_GIT, `error: No such remote: '${name}'`);
    return remote;
  };
  const remoteFree = (root: GitRoot, name: string): void => {
    if (root.remotes.some(one => one.name === name)) throw new Refused(BY_GIT, `error: remote ${name} already exists.`);
  };
  /* the remote's own branches, and the upstreams that name one of them, under another name or under none */
  const moveRemote = (root: GitRoot, from: string, to: string | undefined): void => {
    const under = (name: string): boolean => name.startsWith(`${from}/`);
    const moved = (name: string): string => (to === undefined ? '' : `${to}/${name.slice(from.length + 1)}`);
    root.refs = root.refs
      .filter(ref => to !== undefined || ref.kind !== RefKind.REMOTE || !under(ref.name))
      .map(ref => {
        if (ref.kind === RefKind.REMOTE && under(ref.name)) ref.name = moved(ref.name);
        if (ref.kind === RefKind.LOCAL && under(ref.upstream)) ref.upstream = moved(ref.upstream);
        return ref;
      });
    if (under(root.upstream)) {
      root.upstream = moved(root.upstream);
      if (!root.upstream) [root.ahead, root.behind] = [0, 0];
    }
  };
  world.on(Git.method.addRemote, (state, request, call) => {
    const root = own(state, request.root);
    const [name, address] = [remoteNamed(request.name), addressed(request.address)];
    remoteFree(root, name);
    root.remotes.push(create(GitRemoteSchema, { name, address }));
    tellGit(world, state, call);
    return { message: `Added remote ${name}` };
  });
  world.on(Git.method.renameRemote, (state, request, call) => {
    const root = own(state, request.root);
    const [from, to] = [remoteNamed(request.from), remoteNamed(request.to)];
    const remote = remoteOf(root, from);
    if (from !== to) remoteFree(root, to);
    remote.name = to;
    moveRemote(root, from, to);
    tellGit(world, state, call);
    return { message: `Renamed ${from} to ${to}` };
  });
  world.on(Git.method.setRemoteAddress, (state, request, call) => {
    const root = own(state, request.root);
    const [name, address] = [remoteNamed(request.name), addressed(request.address)];
    remoteOf(root, name).address = address;
    tellGit(world, state, call);
    return { message: `${name} now goes to ${address}` };
  });
  world.on(Git.method.removeRemote, (state, request, call) => {
    const root = own(state, request.root);
    const name = remoteNamed(request.name);
    remoteOf(root, name);
    root.remotes = root.remotes.filter(one => one.name !== name);
    moveRemote(root, name, undefined);
    tellGit(world, state, call);
    return { message: `Removed remote ${name}` };
  });
  world.on(Git.method.forgetCredentials, () => ({ message: 'This page keeps no credentials.' }));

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
  /* "Delete": a shelved change is listed as deleted first, and deleted for good from there */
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

  /* ---- Branches. There is no file here that a checkout would write over, so no change is ever in the way of one:
     what moves is the branch the log and the title bar name. ---- */
  /* a name as git takes it for a branch, as far as a person runs into what it refuses */
  const branchName = (given: string): string => {
    const name = given.trim();
    if (!name) throw new Refused('invalid', 'A branch needs a name.');
    if (/[\s~^:?*[\\]|\.\.|@\{|\/\/|^[-/.]|[/.]$|\.lock$/.test(name))
      throw new Refused(BY_GIT, `fatal: '${name}' is not a valid branch name`);
    return name;
  };
  const local = (root: GitRoot, name: string): GitRef | undefined =>
    root.refs.find(ref => ref.kind === RefKind.LOCAL && ref.name === name);
  const branchFree = (root: GitRoot, name: string): void => {
    if (local(root, name)) throw new Refused(BY_GIT, `fatal: a branch named '${name}' already exists`);
  };
  /* Checks a branch out, or a tag or a commit with no branch. The branch that is left is among the recent ones, and
     says what it follows as every branch does; what was committed on no branch is no longer in the log. */
  const goTo = (state: ProjectState, root: GitRoot, branch: GitRef | undefined, detached = ''): void => {
    const left = refOf(root, root.branch);
    const loose = left
      ? []
      : state.kept.log.filter(commit => behind(state.kept.log, headOf(state, root)).has(commit.hash));
    root.branch = branch?.name ?? '';
    root.detached = branch ? '' : detached;
    root.upstream = branch?.upstream ?? '';
    root.ahead = branch?.ahead ?? 0;
    root.behind = 0;
    counted(state, root);
    root.recent = [left?.name ?? '', ...root.recent]
      .filter((name, at, all) => name && name !== root.branch && all.indexOf(name) === at && local(root, name))
      .slice(0, RECENT_BRANCHES);
    forget(state, loose);
  };
  world.on(Git.method.createBranch, (state, request, call) => {
    const root = own(state, request.root);
    const name = branchName(request.name);
    branchFree(root, name);
    const from = request.at.trim();
    if (from && !commitAt(state, root, from)) recall(state, from);
    const hash = from ? commitAt(state, root, from) : headOf(state, root);
    if (!hash) throw new Refused(BY_GIT, `fatal: not a valid object name: '${from}'`);
    /* a branch that starts at a branch of a remote follows it, as git has it */
    const upstream = root.refs.find(ref => ref.kind === RefKind.REMOTE && ref.name === from)?.name ?? '';
    const branch = create(GitRefSchema, { name, label: name, kind: RefKind.LOCAL, hash, upstream });
    root.refs.push(branch);
    if (request.checkout) goTo(state, root, branch);
    tellGit(world, state, call);
    return { message: `Branch ${name} was created` };
  });
  world.on(Git.method.checkout, (state, request, call) => {
    const root = own(state, request.root);
    const asked = request.ref.trim();
    if (!asked) throw new Refused('invalid', 'Say which branch, tag or commit to check out.');
    const named = refOf(root, asked);
    /* a branch of a remote is checked out as the branch of its name here, which is made where there is none */
    const name = named?.kind === RefKind.LOCAL ? asked : named?.kind === RefKind.REMOTE ? named.label : '';
    if (name && name === root.branch) return { message: `${name} is checked out already` };
    if (name) {
      let branch = local(root, name);
      if (!branch) {
        branch = create(GitRefSchema, { name, label: name, kind: RefKind.LOCAL, hash: named!.hash, upstream: asked });
        root.refs.push(branch);
      }
      goTo(state, root, branch);
    } else {
      if (!commitAt(state, root, asked)) throw new Refused(BY_GIT, `fatal: invalid reference: ${asked}`);
      goTo(state, root, undefined, asked);
    }
    sealHistory(world, state, call);
    tellGit(world, state, call);
    return { message: `Checked out ${name || asked}` };
  });
  world.on(Git.method.renameBranch, (state, request, call) => {
    const root = own(state, request.root);
    const from = request.name.trim();
    const to = branchName(request.to);
    const branch = local(root, from);
    if (!branch) throw new Refused('unknown', `There is no branch ${from} here.`);
    branchFree(root, to);
    Object.assign(branch, { name: to, label: to });
    if (root.branch === from) root.branch = to;
    root.recent = root.recent.map(name => (name === from ? to : name));
    tellGit(world, state, call);
    return { message: `Renamed ${from} to ${to}` };
  });
  /* Deletes a branch, and says how many of its commits were not merged: those that neither what is checked out has,
     nor the branch it follows. They are gone from the log, until the branch is made again where it was. */
  world.on(Git.method.deleteBranch, (state, request, call) => {
    const root = own(state, request.root);
    const name = request.name.trim();
    if (name === root.branch)
      throw new Refused('invalid', `${name} is checked out: check out another branch before it is deleted.`);
    const branch = local(root, name);
    if (!branch) throw new Refused('unknown', `There is no branch ${name} here.`);
    const beside = [headOf(state, root), refOf(root, branch.upstream)?.hash ?? ''].filter(Boolean);
    const lost = Math.min(...beside.map(other => without(state.kept.log, branch.hash, other).length));
    if (lost && !request.unmerged) throw new Refused(BY_GIT, `error: the branch '${name}' is not fully merged`);
    const whole = state.kept.log.filter(commit => behind(state.kept.log, branch.hash).has(commit.hash));
    root.refs = root.refs.filter(ref => ref !== branch);
    root.recent = root.recent.filter(recent => recent !== name);
    forget(state, whole);
    tellGit(world, state, call);
    return {
      message:
        `Deleted branch ${name}` +
        (lost ? `, with ${plural(lost, 'commit')} that ${lost === 1 ? 'was' : 'were'} not merged` : ''),
      hash: branch.hash,
    };
  });
  /* Merges a branch into the one that is checked out: that one is moved forward where it has nothing of its own, and
     has a merge commit on top otherwise. Or rebases it: its own commits are made again on top of the other. Nothing
     is ever in conflict here, as there is no file behind a commit. */
  const integrate =
    (how: 'merge' | 'rebase') =>
    (state: ProjectState, request: { root: string; ref: string }, call: Parameters<typeof tellGit>[2]) => {
      const root = own(state, request.root);
      const other = request.ref.trim();
      const head = refOf(root, root.branch);
      if (!head)
        throw new Refused(
          'invalid',
          `No branch is checked out: there is nothing to ${how === 'merge' ? 'merge into' : 'rebase'}.`,
        );
      const theirs = refOf(root, other);
      if (!theirs) throw new Refused('unknown', `There is no branch or tag ${other} here.`);
      if (theirs === head) throw new Refused('invalid', `${head.name} is the branch that is checked out.`);
      const coming = without(state.kept.log, theirs.hash, head.hash);
      if (!coming.length)
        return { message: how === 'merge' ? 'Already up to date' : `${head.name} is up to date with ${other}` };
      const mine = without(state.kept.log, head.hash, theirs.hash);
      if (how === 'rebase') {
        head.hash = theirs.hash;
        forget(state, mine);
        replay(state, head, mine);
      } else if (!mine.length) head.hash = theirs.hash;
      else {
        const what =
          theirs.kind === RefKind.REMOTE ? 'remote-tracking branch' : theirs.kind === RefKind.TAG ? 'tag' : 'branch';
        commitOnTop(state, `Merge ${what} '${other}' into ${head.name}`, [head.hash, theirs.hash]);
      }
      /* what came in is not pushed either, where the branch follows one the repository has not yet */
      if (root.upstream) root.ahead += coming.length + (how === 'merge' && mine.length ? 1 : 0);
      counted(state, root);
      sealHistory(world, state, call);
      tellGit(world, state, call);
      return { message: how === 'merge' ? `Merged ${other} into ${head.name}` : `Rebased ${head.name} on ${other}` };
    };
  world.on(Git.method.merge, integrate('merge'));
  world.on(Git.method.rebase, integrate('rebase'));
  /* a branch, a tag or a commit beside what is checked out: the commits each has that the other has not, and the
     files of the items those commits touched */
  world.on(Git.method.compare, (state, request) => {
    const root = own(state, request.root);
    const [here, there] = [headOf(state, root), commitAt(state, root, request.ref.trim())];
    if (!there) throw new Refused('unknown', `There is no branch, tag or commit ${request.ref.trim()} here.`);
    const [theirs, ours] = [without(state.kept.log, there, here), without(state.kept.log, here, there)];
    const files = new Map<string, { path: string; state: ChangeState; itemId: string }>();
    for (const commit of [...theirs, ...ours])
      for (const file of touchedFiles(state, commit)) if (!files.has(file.itemId)) files.set(file.itemId, file);
    return {
      theirs: theirs.map(commit => clone(GitCommitSchema, commit)),
      ours: ours.map(commit => clone(GitCommitSchema, commit)),
      files: [...files.values()].map(file => create(CommitFileSchema, file)),
    };
  });

  /* ---- A commit of the log: what it changed, and what is done from it. ---- */
  const commitOf = (state: ProjectState, hash: string): GitCommit => {
    const asked = hash.trim();
    const found = asked ? state.kept.log.find(commit => commit.hash.startsWith(asked)) : undefined;
    if (!found) throw new Refused('unknown', `There is no commit ${asked} here.`);
    return found;
  };
  /* a commit with the files of the items it touched, and the branches that have it behind them */
  world.on(Git.method.readCommit, (state, request) => {
    const root = own(state, request.root);
    const commit = commitOf(state, request.hash);
    return {
      commit: clone(GitCommitSchema, commit),
      fullMessage: commit.message,
      files: touchedFiles(state, commit).map(file => create(CommitFileSchema, file)),
      branches: root.refs
        .filter(ref => ref.kind !== RefKind.TAG && behind(state.kept.log, ref.hash).has(commit.hash))
        .map(ref => ref.name),
    };
  });
  /* what a commit that takes another back does to an item: one that was added is deleted, and the other way round */
  const takenBack = (was: ChangeState): ChangeState =>
    was === ChangeState.ADDED ? ChangeState.DELETED : was === ChangeState.DELETED ? ChangeState.ADDED : was;
  /* Applies the change of a commit on top of what is checked out, as a commit of its own by the one who made the
     first, or takes it back in a commit of the person's own. Nothing is ever in conflict here, as there is no file
     behind a commit; a commit whose change is here already, and one that is not here to take back, are refused. */
  const applying =
    (how: 'cherry-pick' | 'revert') =>
    (state: ProjectState, request: { root: string; hash: string }, call: Parameters<typeof tellGit>[2]) => {
      const root = own(state, request.root);
      const commit = commitOf(state, request.hash);
      if (commit.parents.length > 1)
        throw new Refused(BY_GIT, `error: commit ${commit.hash} is a merge but no -m option was given.`);
      const at = headOf(state, root);
      const here = behind(state.kept.log, at).has(commit.hash);
      if (how === 'cherry-pick' && here)
        throw new Refused(
          'invalid',
          `${commit.hash} is behind what is checked out already: there is nothing to apply.`,
        );
      if (how === 'revert' && !here)
        throw new Refused(
          'invalid',
          `${commit.hash} is not behind what is checked out: there is nothing to take back.`,
        );
      if (how === 'cherry-pick') {
        const me = state.kept.git!.people[0] ?? '';
        const made = commitOnTop(state, commit.message, [at].filter(Boolean), clone(GitCommitSchema, commit).touched);
        Object.assign(made, { author: commit.author, at: commit.at, committer: me === commit.author ? '' : me });
      } else
        commitOnTop(
          state,
          `Revert "${commit.message}"`,
          [at],
          commit.touched.map(touched => ({ itemId: touched.itemId, state: takenBack(touched.state) })),
        );
      if (root.branch && root.upstream) root.ahead++;
      sealHistory(world, state, call);
      tellGit(world, state, call);
      return {
        message: `${how === 'cherry-pick' ? 'Cherry-pick' : 'Revert'} successful: ${commit.hash} ${commit.message}`,
      };
    };
  world.on(Git.method.cherryPick, applying('cherry-pick'));
  world.on(Git.method.revert, applying('revert'));
  /* "Reset Current Branch to Here": the branch is at the commit, and the commits it had on top of it are gone from
     the log as far as no other branch or tag has them. Soft and mixed leave what they changed as changes that are not
     committed, which are one and the same here, as nothing is staged; hard leaves no change at all. */
  world.on(Git.method.reset, (state, request, call) => {
    const git = state.kept.git!;
    const root = own(state, request.root);
    if (![ResetMode.SOFT, ResetMode.MIXED, ResetMode.HARD].includes(request.mode))
      throw new Refused('invalid', 'Choose how the branch is reset: soft, mixed or hard.');
    const head = refOf(root, root.branch);
    if (!head) throw new Refused('invalid', 'No branch is checked out: there is nothing to reset.');
    const commit = commitOf(state, request.hash);
    const mine = without(state.kept.log, head.hash, commit.hash);
    head.hash = commit.hash;
    forget(state, mine);
    if (request.mode === ResetMode.HARD) {
      for (const group of root.changes) {
        const tracked = git.items.find(item => item.itemId === group.itemId);
        if (tracked) tracked.state = ChangeState.UNSPECIFIED;
      }
      root.changes = [];
    } else {
      /* the oldest of the commits says what an item is now: added where that one added it, changed otherwise */
      const list = activeChangelist(state);
      for (const touched of [...mine].reverse().flatMap(gone => gone.touched)) {
        const item = state.items.get(touched.itemId);
        const [path] = item ? filesOf(world, state, item) : [];
        if (!item || !path || root.changes.some(change => change.itemId === item.id)) continue;
        root.changes.push(
          create(ChangeGroupSchema, {
            itemId: item.id,
            files: [create(ChangedFileSchema, { path, state: touched.state, changelist: list })],
          }),
        );
        const tracked = gitOf(state, item);
        if (tracked.state === ChangeState.UNSPECIFIED) tracked.state = touched.state;
      }
    }
    counted(state, root);
    sealHistory(world, state, call);
    tellGit(world, state, call);
    return { message: `Reset ${root.branch} to ${commit.hash}` };
  });

  serveGitFiles(world, fromRoot);

  /* Conflicts: there is no file behind a commit here, so nothing is ever in conflict and the repository is never in the
     middle of anything. What is asked of a conflict is answered as a real workspace answers it of a file that is in
     none. */
  const inNone = (files: readonly (FileRef | undefined)[]): never => {
    if (!files.length || files.some(file => !file?.itemId && !file?.path))
      throw new Refused('invalid', 'No file was named.');
    throw new Refused('gone', 'That file is not in conflict.');
  };
  world.on(Git.method.conflict, (_state, request) => inNone([request.file]));
  world.on(Git.method.resolve, (_state, request) => inNone([request.file]));
  world.on(Git.method.acceptYours, (_state, request) => inNone(request.files));
  world.on(Git.method.acceptTheirs, (_state, request) => inNone(request.files));
  const inTheMiddleOfNothing = (how: string) => (): never => {
    throw new Refused('invalid', `The repository is in the middle of nothing: there is nothing to ${how}.`);
  };
  world.on(Git.method.continue, inTheMiddleOfNothing('continue'));
  world.on(Git.method.abort, inTheMiddleOfNothing('abort'));
}
