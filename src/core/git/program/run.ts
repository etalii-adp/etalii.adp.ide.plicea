/* Running git (research R13; contracts/workspace-service.md, "Git: the table"). The program runs the git that is on
   the computer, and it runs it here and nowhere else: every action is one row of TABLE, which is the table of the
   contract, and what is not a row cannot be run.

   - git is started with execFile and its arguments as a list. There is no shell, so nothing a page sends is ever read
     as a command.
   - What a page sends reaches git only as a path after `--`, or as a ref, a hash or a count that was checked here
     first, so none of it is ever read as an option. Paths are literal (GIT_LITERAL_PATHSPECS): `*` and `:(…)` are
     the names of files.
   - git never asks on a terminal (GIT_TERMINAL_PROMPT=0), and the program has no prompt of its own and no call that
     takes an account or its password: the credentials are the person's own, held by git's credential helper and the
     SSH agent as in a terminal (FR-037). An address a repository is cloned from is taken with no password in it.
   - A row that only reads runs nothing of the repository (core.fsmonitor=false) and takes no lock
     (GIT_OPTIONAL_LOCKS=0), so that opening and browsing change nothing.
   - What git says when it refuses is what the page shows, with an address that holds a name and a password cut to its
     host. */
import { ignored, log } from '../../log';
import { execFile } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { Refused } from '../../storage/backend';
import { gitCommand, NO_GIT } from './executable';
import { addressRefusal, remoteNameRefusal } from '../../storage/remotes';
import type { GitRow, GitRows } from '../port';
import { drop } from '../../platform/drop';

/* ---- what a value has to be before git is handed it -------------------------------------------------------------- */

const invalid = (words: string): Refused => new Refused('invalid', words);

/* A name of a branch, a tag or a remote branch. Not all of git's rules, which git applies itself: what is refused here
   is what could be read as something else than a name, as an option, a range or a path. */
const REF = /^(?![-/.])(?!.*(?:\.\.|\/\/|\/\.|@\{|\.lock(?:\/|$)))[^\0-\x20\x7f~^:?*[\\]+(?<![/.])$/;
/* A name of a branch or a tag, as given, refusing one that git would read as something else. */
export function ref(value: string): string {
  if (value.length > 250 || !REF.test(value) || value === '@') {
    throw invalid(`"${value}" is not a name of a branch or a tag.`);
  }
  return value;
}
/* a commit by its hash, whole or as git abbreviates it */
export function hash(value: string): string {
  if (!/^[0-9a-f]{4,64}$/.test(value)) {
    throw invalid(`"${value}" is not a commit.`);
  }
  return value;
}
/* a branch, a tag or a commit */
export const rev = (value: string): string => (/^[0-9a-f]{4,64}$/.test(value) ? value : ref(value));
/* how many, or how many to skip */
export function count(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 1_000_000_000) {
    throw invalid(`${value} is not a count.`);
  }
  return String(value);
}
/* A file or a folder by its path from the repository's folder, with / between its folders. It stays inside the
   repository: no folder above it, nothing of git's own, and no name that begins as a drive of Windows does, which
   after a folder of the repository is that drive all the same. */
export function path(value: string): string {
  const names = value.split('/');
  if (
    !value ||
    value.includes('\0') ||
    value.includes('\\') ||
    /(^|\/)[A-Za-z]:/.test(value) ||
    names.some(name => !name || name === '.' || name === '..') ||
    names[0].toLowerCase() === '.git'
  ) {
    throw invalid(`"${value}" is not a file of this repository.`);
  }
  return value;
}
/* the repository's own folder, or a folder in it */
const folder = (value: string): string => (value === '' || value === '.' ? '.' : path(value));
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

interface Row {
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
const TABLE = {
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

/* the rows and what each takes are the port's (port.ts, GitRows): the table holds every one of them, and no other */
export type { GitRow, RowValues } from '../port';

/* ---- running a row ----------------------------------------------------------------------------------------------- */

/* what git answered: what it wrote, as text and as the bytes of a file, what it said beside it, and its exit code */
export interface Ran {
  out: string;
  bytes: Buffer;
  said: string;
  code: number;
}
/* git refused, or is not there: its own words */
export class GitRefused extends Error {
  constructor(
    readonly words: string,
    readonly code: number | null,
    /* true where there is no git to run */
    readonly missing = false,
  ) {
    super(words);
  }
}
export { NO_GIT, tooOld } from './executable';

/* What git said, as a page shows it: an address that holds a name and a password, or a name alone on the web, where
   the name is often a token, is cut to its host. */
export const withoutSecrets = (words: string): string =>
  words
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@:'"]*:[^\s/@'"]*@([^\s/:'"]+)[^\s'"]*/gi, '$1$2')
    .replace(/\b(https?:\/\/)[^\s/@:'"]+@([^\s/:'"]+)[^\s'"]*/gi, '$1$2');

/* what of the program's own surroundings would point git somewhere else than the folder it is run in */
const ELSEWHERE = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_NAMESPACE', 'GIT_PREFIX'];

/* how much git may write before it is stopped: a file at a commit can be large */
const MOST = 512 * 1024 * 1024;

/* What carries out a row: git itself, or in a test that is not about git, a runner of the test's own, which is given
   the row by its name and the values that were checked, and answers as git would or refuses as git does. */
export type GitRunner = (within: string, name: GitRow, values: readonly unknown[]) => Promise<Ran>;
/* Where the environment names a file with ADP_GIT_TRACE, every start of git is written there with how long it took,
   and what the watcher of a repository's state heard and did: for finding out where the time between a change and
   the page showing it goes on a computer where it is long. Nothing is written otherwise. */
const traceTo = process.env.ADP_GIT_TRACE;
export const gitTrace: ((said: string) => void) | undefined = traceTo
  ? said => {
      try {
        appendFileSync(traceTo, `${Date.now()} ${said}\n`);
      } catch (error) {
        /* a trace that cannot be written stops nothing */
        log.debug('git/program/run', 'An error was let go', error);
      }
    }
  : undefined;

/* How many rows that do something the program began and ended, in whatever repository: what was read of a repository
   began after everything the program had git do where none was going on then and none began since. */
const writes = { begun: 0, ended: 0 };
export const gitWrites = (): { begun: number; going: number } => ({
  begun: writes.begun,
  going: writes.begun - writes.ended,
});

let runner: GitRunner | undefined;
const starts: Record<string, number> = {};
/* how many times git itself was started for each row since the program began: a start is what a read of git costs,
   on Windows above all, and a test counts them */
export const gitStarts = (): Readonly<Record<string, number>> => starts;
/* The online version's tokens (etalii.adp spec 106, FR-020): where the browser's git pushes for a visitor, the token given with a push
   is lent to it for that push, and it forgets the ones it keeps on "Forget Credentials". git itself is never handed
   one: the program's credentials are the person's own, with git's credential helper. */
export interface PushCredentials {
  lend: (address: string, token: string, remember: boolean) => Promise<void>;
  done: () => void;
  forgetAll: () => Promise<void>;
}
let credentials: PushCredentials | undefined;
/* Sets the credentials git pushes with. */
export function useCredentials(given: PushCredentials): void {
  credentials = given;
}
export const pushCredentials = (): PushCredentials | undefined => credentials;

/* a test hands in the runner that carries out every row from now on; nothing hands git back */
export function useGitRunner(given: GitRunner): void {
  runner = given;
}

/* Runs one row of the table in a folder: the repository's root, or the folder a repository is made in. A row that is
   not in the table is refused, as is a value that is not what its row takes. */
export function runGit<N extends GitRow>(within: string, name: N, ...values: GitRows[N]): Promise<Ran> {
  return tracked(name, values, row => (runner ? runner(within, name, values) : execute(within, row)));
}
/* every question of the table, by its name */
export const ROWS = Object.keys(TABLE) as GitRow[];
/* What every answer to a question goes through, whoever gives it: a question that is not in the table is refused, as
   is a value that is not what its row takes, and the question is counted and timed. */
export function tracked<N extends GitRow, T>(
  name: N,
  values: GitRows[N],
  answer: (row: Row) => Promise<T>,
): Promise<T> {
  if (!Object.hasOwn(TABLE, name)) {
    return Promise.reject(invalid('git is not asked that here.'));
  }
  let row: Row;
  try {
    row = (TABLE[name] as (...given: unknown[]) => Row)(...values);
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
  /* a question another than git answers counts as a start as well: in the online version's worker, every one is answered so */
  starts[name] = (starts[name] ?? 0) + 1;
  const began = Date.now();
  if (!row.reads) {
    writes.begun++;
  }
  return answer(row).finally(() => {
    if (!row.reads) {
      writes.ended++;
    }
    gitTrace?.(`git ${name} ${Date.now() - began} ms`);
  });
}

/* runs git itself */
function execute(within: string, row: Row): Promise<Ran> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_LITERAL_PATHSPECS: row.plainPaths ? '0' : '1',
  };
  for (const key of ELSEWHERE) {
    drop(env, key);
  }
  if (row.reads) {
    env.GIT_OPTIONAL_LOCKS = '0';
  }
  if (row.noFetch) {
    env.GIT_NO_LAZY_FETCH = '1';
  }
  const args = [
    '-c',
    'core.quotepath=false',
    /* a work tree of a link is deep in the system's data folder, deeper than Windows takes without this */
    ...(process.platform === 'win32' ? ['-c', 'core.longpaths=true'] : []),
    ...(row.reads ? ['-c', 'core.fsmonitor=false'] : []),
    ...(row.noEditor ? ['-c', 'core.editor=true'] : []),
    ...row.args,
  ];
  return new Promise((done, refused) => {
    const child = execFile(
      gitCommand(),
      args,
      { cwd: within, env, encoding: 'buffer', maxBuffer: MOST, windowsHide: true },
      (error, out, err) => {
        const said = withoutSecrets(err.toString('utf8').trim());
        const code = error ? (typeof error.code === 'number' ? error.code : null) : 0;
        if (error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
          refused(new GitRefused(NO_GIT, null, true));
        } else if (code === 0 || (code !== null && row.answers?.includes(code))) {
          done({ out: out.toString('utf8'), bytes: out, said, code });
        } else {
          refused(
            new GitRefused(said || withoutSecrets(out.toString('utf8').trim()) || 'git stopped without a word.', code),
          );
        }
      },
    );
    /* git reads what it is given, and nothing where it is given nothing: it can never wait for a person. A git that
       ended before it read what it was handed has answered already, and that its input is closed is said there: no
       error of the program's, which would stop it. */
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(row.input ?? '');
  });
}

/* ---- one change of a repository at a time ------------------------------------------------------------------------ */

const turns = new Map<string, Promise<unknown>>();
const changes = new Map<string, number>();
/* How many times the program began or ended a change of a repository: an odd number while it is in the middle of
   one. What was read of the repository is of this moment only where the number is even and what it was when the
   reading began: read before a change, across one or in the middle of one, it may say what the change makes
   untrue. */
export const changesOf = (repository: string): number => changes.get(repository) ?? 0;
/* What changes a repository is carried out after what changed it before: git keeps one index, and two changes at once
   would find it locked. */
export function changing<T>(repository: string, change: () => Promise<T>): Promise<T> {
  const before = turns.get(repository) ?? Promise.resolve();
  const counted = async (): Promise<T> => {
    changes.set(repository, changesOf(repository) + 1);
    try {
      return await change();
    } finally {
      changes.set(repository, changesOf(repository) + 1);
    }
  };
  const turn = before.then(counted, counted);
  const settled = turn.catch(ignored('git/program/run'));
  turns.set(repository, settled);
  void settled.then(() => {
    if (turns.get(repository) === settled) {
      turns.delete(repository);
    }
  });
  return turn;
}
