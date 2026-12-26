/* Every command of Git the program runs, with what it reads and changes. */
import { addressRefusal, remoteNameRefusal } from '../../../storage/remotes';
import { count, folder, hash, invalid, path, ref, rev } from './arguments';
import type { GitRow, GitRows } from '../../port';

/* a remote by the name the repository has for it */
function remote(value: string): string {
  const refusal = remoteNameRefusal(value);
  if (refusal) {
    throw invalid(refusal);
  }
  return value;
}
/* who a commit of the program's own is by: a name or an address of one line, with nothing git reads as more */
function person(value: string): string {
  if (!value.trim() || value.length > 200 || /[\0-\x1f\x7f<>]/.test(value)) {
    throw invalid('That is not a name a commit can be by.');
  }
  return value;
}
/* Where a repository is cloned from: see addressRefusal (FR-037). */
export function address(value: string): string {
  const refusal = addressRefusal(value);
  if (refusal) {
    throw invalid(refusal);
  }
  return value;
}
/* a folder or a file of this computer that the program itself named: whole, and never a page's text */
function own(value: string): string {
  if (!/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(value) || value.includes('\0')) {
    throw new Error(`Not a whole path of this computer: ${value}`);
  }
  return value;
}
/* What keeps a log or a commit to a folder or a file. The repository's own folder is no path: git leaves a merge that
   changed nothing out of the log of a path, and the log of the repository has every commit. */
const inside = (value: string): string[] => (value === '' || value === '.' ? [] : ['--', path(value)]);
/* objects by their hashes, a line for each, as git reads them */
const hashes = (values: readonly string[]): string => values.map(value => hash(value) + '\n').join('');
const several = (values: readonly string[]): string[] => {
  if (!values.length) {
    throw invalid('No file was named.');
  }
  return values.map(path);
};

/* ---- the table --------------------------------------------------------------------------------------------------- */

/* the fields of a commit, with the unit separator between them; git ends a commit with a NUL (-z) */
export const COMMIT_FORMAT = ['%H', '%h', '%P', '%an', '%ae', '%aI', '%cn', '%cI', '%B'].join('%x1f');
/* the fields of a commit whose changes are read: what starts it is in no name of a file git writes beside it */
export const CHANGES_START = '\x01';
export const CHANGES_FORMAT = '%x01%H%x1f%aN%x1f%s';
/* the fields of a branch or a tag, with a NUL between them and a line for each */
export const REF_FORMAT = [
  '%(refname)',
  '%(objectname)',
  '%(objectname:short)',
  '%(*objectname)',
  '%(upstream:short)',
  '%(upstream:track,nobracket)',
  '%(HEAD)',
].join('%00');

export interface Row {
  args: string[];
  /* only reads: runs nothing of the repository and takes no lock */
  reads?: true;
  /* what git is given to read */
  input?: string;
  /* the exit codes that are an answer as well as 0, where git answers with one */
  answers?: number[];
  /* an object that is not in the clone is not asked of its remote: a clone without its files stays one */
  noFetch?: true;
  /* git writes a message of its own where it would open an editor for one */
  noEditor?: true;
  /* git takes no word on how paths are read here: each is given so that it can be read in no other way */
  plainPaths?: true;
}
const reads = (...args: string[]): Row => ({ args, reads: true });
const does = (...args: string[]): Row => ({ args });
const RESET = { soft: '--soft', mixed: '--mixed', hard: '--hard' } as const;
const SIDE = { ours: '--ours', theirs: '--theirs' } as const;
const GOING = { abort: '--abort', continue: '--continue' } as const;
const STAGE = { base: 1, ours: 2, theirs: 3 } as const;
/* one of the few words a row takes */
function word<W extends object>(words: W, given: keyof W): W[keyof W] {
  if (!Object.hasOwn(words, given)) {
    throw invalid('git is not asked that here.');
  }
  return words[given];
}

/* Every action the program has git carry out: the subcommand, its fixed options, and where a value goes. */
export const TABLE = {
  /* which git this is */
  version: () => reads('--version'),
  /* What the administration portal shows of a repository, and nothing else of it (spec 101, research R13): the names
     of its remotes and the address of each, what is checked out by its branch or its tag, the last commit, and how
     far it is ahead and behind. git's configuration is never read as text, and no credential is asked for. */
  remotes: () => reads('remote'),
  remoteAddress: (name: string, push: boolean) => reads('remote', 'get-url', ...(push ? ['--push'] : []), remote(name)),
  /* The remotes, changed as IntelliJ's Manage Remotes changes them (etalii.adp spec 106, contracts/git-remotes.md): each
     remote's name and its fetch and push addresses, and a remote added, renamed, given another address and removed.
     A name is what a remote's name may be here, an address what a repository is cloned from (no password in it). */
  remotesWithAddresses: () => reads('remote', '-v'),
  remoteAdd: (name: string, to: string) => does('remote', 'add', remote(name), address(to)),
  remoteRename: (from: string, to: string) => does('remote', 'rename', remote(from), remote(to)),
  remoteSetUrl: (name: string, to: string) => does('remote', 'set-url', remote(name), address(to)),
  remoteRemove: (name: string) => does('remote', 'remove', remote(name)),
  /* the tags of a repository at an address, without cloning it: where the versions of the tools a repository holds are
     found (the setting toolLocations.repositories) */
  remoteTags: (at: string) => reads('ls-remote', '--tags', '--refs', '--', address(at)),
  headBranch: (): Row => ({ args: ['symbolic-ref', '--quiet', '--short', 'HEAD'], reads: true, answers: [1] }),
  headTag: (): Row => ({ args: ['describe', '--tags', '--exact-match', 'HEAD'], reads: true, answers: [128] }),
  lastCommit: (): Row => ({
    args: ['log', '-1', '--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s'],
    reads: true,
    answers: [128],
  }),
  aheadBehind: (upstream: string) => reads('rev-list', '--left-right', '--count', `HEAD...${ref(upstream)}`),
  /* finding the repository: its folder, where git keeps its own of this clone, and of every clone of it */
  where: () => reads('rev-parse', '--show-toplevel', '--absolute-git-dir', '--git-common-dir'),
  /* changes */
  /* changes, and with them what is ignored: a file by its path, and a folder that is ignored as a whole once */
  status: (root: string) =>
    reads(
      'status',
      '--porcelain=v2',
      '-z',
      '--branch',
      '--untracked-files=all',
      '--ignored=matching',
      '--',
      folder(root),
    ),
  checkIgnore: (paths: readonly string[]): Row => ({
    args: ['check-ignore', '-z', '--stdin'],
    reads: true,
    /* this one refuses to be told that paths are literal, and ./ keeps one from starting as anything else */
    input: several(paths)
      .map(one => `./${one}\0`)
      .join(''),
    plainPaths: true,
    answers: [1],
  }),
  /* branches and tags */
  refs: () => reads('for-each-ref', `--format=${REF_FORMAT}`, 'refs/heads', 'refs/remotes', 'refs/tags'),
  /* log: of what is checked out or of a branch, a tag or a commit, and of every branch and tag; a commit comes
     before its parents */
  log: (limit: number, skip: number, from: string, within: string) =>
    reads(
      'log',
      '-z',
      `--format=${COMMIT_FORMAT}`,
      '--parents',
      '--date-order',
      '-n',
      count(limit),
      '--skip',
      count(skip),
      ...(from ? [rev(from)] : []),
      ...inside(within),
    ),
  logAll: (limit: number, skip: number, within: string) =>
    reads(
      'log',
      '-z',
      `--format=${COMMIT_FORMAT}`,
      '--parents',
      '--date-order',
      '--all',
      '-n',
      count(limit),
      '--skip',
      count(skip),
      ...inside(within),
    ),
  /* The history of a repository as it is played: every commit but the merges with its moment, what a part of them
     changed, every file of a commit, and how large files are. The commits and the objects are handed to git as what it
     reads, so that a part is as long as it has to be. */
  timeline: (from: string, within: string) =>
    reads('log', '--format=%H %ct', '--date-order', '--no-merges', rev(from), ...inside(within)),
  changes: (commits: readonly string[], within: string): Row => ({
    args: [
      'log',
      '--no-walk=unsorted',
      '--stdin',
      '-z',
      '--root',
      '--raw',
      '--no-abbrev',
      '--no-renames',
      '--no-ext-diff',
      '--no-show-signature',
      `--format=${CHANGES_FORMAT}`,
      ...inside(within),
    ],
    reads: true,
    input: hashes(commits),
  }),
  stoodAt: (from: string, moment: number) =>
    reads('rev-list', '-1', '--first-parent', `--min-age=${Math.max(0, Math.floor(Number(moment) || 0))}`, rev(from)),
  tree: (at: string, within: string) => reads('ls-tree', '-r', '-z', '--full-tree', rev(at), ...inside(within)),
  sizes: (blobs: readonly string[]): Row => ({
    args: ['cat-file', '--batch-check=%(objectsize)'],
    reads: true,
    noFetch: true,
    input: hashes(blobs),
  }),
  /* the branches that have a commit behind them */
  containing: (commit: string) =>
    reads('for-each-ref', '--format=%(refname)', '--contains', hash(commit), 'refs/heads', 'refs/remotes'),
  /* a commit */
  show: (commit: string, root: string) =>
    reads('show', '-z', `--format=${COMMIT_FORMAT}`, '--name-status', '--no-ext-diff', hash(commit), ...inside(root)),
  /* a file at a commit */
  fileAt: (at: string, file: string) => reads('cat-file', '-p', `${rev(at)}:${path(file)}`),
  /* difference */
  diff: (from: string, to: string, within: string) =>
    reads('diff', '--no-ext-diff', '--no-textconv', '-z', '--name-status', rev(from), rev(to), '--', folder(within)),
  /* annotate */
  blame: (at: string, file: string) => reads('blame', '--porcelain', rev(at), '--', path(file)),
  /* what a push would send */
  outgoing: (upstream: string, branch: string) =>
    reads('log', '-z', `--format=${COMMIT_FORMAT}`, `${ref(upstream)}..${ref(branch)}`),
  /* a merge before it is made */
  mergePreview: (ours: string, theirs: string): Row => ({
    args: ['merge-tree', '--write-tree', '--name-only', rev(ours), rev(theirs)],
    reads: true,
    answers: [1],
  }),
  /* checking a name */
  checkName: (name: string) => reads('check-ref-format', '--branch', ref(name)),

  /* commit: the message is in a file the program wrote */
  add: (paths: readonly string[]) => does('add', '--', ...several(paths)),
  commit: (messageFile: string, amend: boolean, paths: readonly string[]) =>
    does('commit', '-F', own(messageFile), ...(amend ? ['--amend'] : []), '--only', '--', ...paths.map(path)),
  /* A commit the program makes in a name it is given, of files it wrote itself in a repository of its own (spec 101:
     the data folder). The name and the address are config values of this one run, never options, and the commit is
     not signed: there is no person at a prompt for a key. */
  commitAs: (messageFile: string, name: string, email: string, paths: readonly string[], amend = false): Row => ({
    args: [
      '-c',
      `user.name=${person(name)}`,
      '-c',
      `user.email=${person(email)}`,
      '-c',
      'commit.gpgsign=false',
      'commit',
      '--quiet',
      '-F',
      own(messageFile),
      /* an amended commit is by who amends it, and may name no file: it then gets another message alone */
      ...(amend ? ['--amend', '--reset-author'] : []),
      '--only',
      '--',
      ...(amend ? paths.map(path) : several(paths)),
    ],
  }),
  /* rollback */
  restore: (paths: readonly string[]) =>
    does('restore', '--source=HEAD', '--staged', '--worktree', '--', ...several(paths)),
  clean: (paths: readonly string[]) => does('clean', '-f', '--', ...several(paths)),
  /* a file that was added and never committed is one git does not track again; the file stays */
  forget: (paths: readonly string[]) => does('rm', '--cached', '--quiet', '--', ...several(paths)),
  /* fetch */
  fetch: (from: string) => does('fetch', '--prune', ...(from ? [remote(from)] : [])),
  /* update */
  merge: (theirs: string): Row => ({ args: ['merge', '--no-edit', rev(theirs)], noEditor: true }),
  rebase: (onto: string): Row => ({ args: ['rebase', rev(onto)], noEditor: true }),
  mergeGoing: (how: keyof typeof GOING): Row => ({ args: ['merge', word(GOING, how)], noEditor: true }),
  rebaseGoing: (how: keyof typeof GOING): Row => ({ args: ['rebase', word(GOING, how)], noEditor: true }),
  /* push */
  push: (to: string, branch: string, as: string, force: boolean) =>
    does(
      'push',
      ...(force ? ['--force-with-lease'] : []),
      remote(to),
      as && as !== branch ? `${ref(branch)}:${ref(as)}` : ref(branch),
    ),
  pushNew: (to: string, branch: string) => does('push', '--set-upstream', remote(to), ref(branch)),
  /* branches */
  branch: (name: string, at: string) => does('branch', ref(name), ...(at ? [rev(at)] : [])),
  switch: (name: string) => does('switch', ref(name)),
  switchDetached: (at: string) => does('switch', '--detach', rev(at)),
  branchRename: (from: string, to: string) => does('branch', '-m', ref(from), ref(to)),
  branchDelete: (name: string, unmerged: boolean) => does('branch', unmerged ? '-D' : '-d', ref(name)),
  /* from a commit */
  cherryPick: (commit: string): Row => ({ args: ['cherry-pick', hash(commit)], noEditor: true }),
  revert: (commit: string): Row => ({ args: ['revert', '--no-edit', hash(commit)], noEditor: true }),
  reset: (mode: keyof typeof RESET, commit: string) => does('reset', word(RESET, mode), hash(commit)),
  cherryPickGoing: (how: keyof typeof GOING): Row => ({
    args: ['cherry-pick', word(GOING, how)],
    noEditor: true,
  }),
  revertGoing: (how: keyof typeof GOING): Row => ({ args: ['revert', word(GOING, how)], noEditor: true }),
  /* shelving: a patch of the changes, and the patch brought back */
  patch: (paths: readonly string[]) => reads('diff', '--binary', 'HEAD', '--', ...several(paths)),
  apply: (patchFile: string) => does('apply', '--3way', own(patchFile)),
  /* conflicts */
  conflictSide: (side: keyof typeof STAGE, file: string) => reads('show', `:${word(STAGE, side)}:${path(file)}`),
  resolveWith: (side: keyof typeof SIDE, file: string) => does('checkout', word(SIDE, side), '--', path(file)),
  /* a linked repository, in the system's data folder */
  cloneBare: (from: string, into: string) => does('clone', '--no-checkout', '--', address(from), own(into)),
  worktree: (into: string, at: string) => does('worktree', 'add', own(into), rev(at)),
  /* a new project */
  init: (branch: string) => does('init', '--quiet', `--initial-branch=${ref(branch)}`),
  /* a project from an address, with a branch or a tag of it checked out where one is named */
  clone: (from: string, into: string, at = '') =>
    does('clone', ...(at ? ['--branch', ref(at)] : []), '--', address(from), own(into)),
} satisfies { [N in GitRow]: (...values: GitRows[N]) => Row };
