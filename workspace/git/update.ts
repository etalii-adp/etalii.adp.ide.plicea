/* Fetch and Update Project on the real repository (FR-031; contracts/git-concepts.md, "Update Project"). A fetch asks
   the remotes and takes nothing in. An update takes in what the branch that is followed has: merged into the branch
   that is checked out, with the commits that were not pushed rebased on top of it, or, as "Reset to the Remote
   Branch", with the branch made as the remote has it. Setting the local changes aside and putting them back is the
   shelf's, and whoever calls this does it around the update.

   Nothing here is a row of its own in the table of what git is asked: what came in is the log of one branch without
   another, which is what a push reads the other way round, and the files that are another now are the difference of
   two commits. */
import { ChangeState } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { changing, runGit } from './run';
import { parseStatus } from './status';

/* a commit as the log has it */
export interface CommitRead {
  hash: string;
  short: string;
  parents: string[];
  author: string;
  email: string;
  /* when it was made, as RFC 3339 */
  at: string;
  /* who committed it, and when, as RFC 3339: the order git has the commits of a log in */
  committer: string;
  committed: string;
  /* its message, whole */
  message: string;
}
/* reads a log in the format of the table: a commit ends with a NUL, and its fields have the unit separator between
   them */
export function parseCommits(out: string): CommitRead[] {
  const commits: CommitRead[] = [];
  for (const record of out.split('\0')) {
    const [hash, short, parents, author, email, at, committer, committed, ...message] = record
      .replace(/^\n+/, '')
      .split('\x1f');
    if (!hash || short === undefined) continue;
    commits.push({
      hash,
      short,
      parents: parents ? parents.split(' ') : [],
      author,
      email,
      at,
      committer: committer ?? '',
      committed: committed ?? '',
      message: message.join('\x1f').replace(/\n+$/, ''),
    });
  }
  return commits;
}

/* a file that is another between two commits, by its path from the repository's folder */
export interface FileRead {
  path: string;
  state: ChangeState;
  previous?: string;
}
const STATES: Record<string, ChangeState> = {
  A: ChangeState.ADDED,
  D: ChangeState.DELETED,
  R: ChangeState.RENAMED,
  C: ChangeState.ADDED,
};
/* reads `diff -z --name-status`: a letter and a path, each ended by a NUL, and two paths where a file has another
   name */
export function parseFiles(out: string): FileRead[] {
  const files: FileRead[] = [];
  const parts = out.split('\0');
  for (let at = 0; at + 1 < parts.length; at++) {
    const letter = parts[at][0];
    if (!letter) continue;
    if (letter === 'R' || letter === 'C') {
      const previous = parts[++at];
      files.push({ path: parts[++at], state: STATES[letter], ...(letter === 'R' ? { previous } : {}) });
    } else files.push({ path: parts[++at], state: STATES[letter] ?? ChangeState.MODIFIED });
  }
  return files;
}

/* asks the remotes what they have, and takes nothing in; a branch that is gone there is gone here as a remote one */
export function fetch(repository: string): Promise<void> {
  return changing(repository, async () => {
    await runGit(repository, 'fetch', '');
  });
}

/* the commits one branch has and another has not, the newest first */
export async function commitsOf(repository: string, without: string, branch: string): Promise<CommitRead[]> {
  return parseCommits((await runGit(repository, 'outgoing', without, branch)).out);
}

/* The files of a folder of the repository that are another between two commits, each by its path from that folder.
   `root` is the folder from the repository's, with / between its folders, and empty for the repository's own. */
export async function filesBetween(repository: string, from: string, to: string, root: string): Promise<FileRead[]> {
  const inside = root ? root + '/' : '';
  const within = (path: string | undefined): string | undefined =>
    path?.startsWith(inside) ? path.slice(inside.length) : undefined;
  return parseFiles((await runGit(repository, 'diff', from, to, root)).out).flatMap((file): FileRead[] => {
    const path = within(file.path);
    if (path === undefined) return [];
    const previous = within(file.previous);
    return [{ path, state: file.state, ...(previous === undefined ? {} : { previous }) }];
  });
}

/* What of the whole repository a reset to a commit would lose without a word: a tracked file that is changed and was
   not set aside, which is one outside the project's root folder, and a file git does not track where the commit has
   one. Each by its path from the repository's folder. */
export async function lostByReset(repository: string, head: string, to: string): Promise<string[]> {
  const status = parseStatus((await runGit(repository, 'status', '')).out);
  const coming = new Set(
    parseFiles((await runGit(repository, 'diff', head, to, '')).out)
      .filter(file => file.state !== ChangeState.DELETED)
      .map(file => file.path),
  );
  return status.changed
    .filter(change => change.state !== ChangeState.UNVERSIONED || coming.has(change.path))
    .map(change => change.path);
}

export type Taking = 'merge' | 'rebase' | 'reset';
/* Takes in what a branch of a remote has: `upstream` is its name here, as origin/main, and `hash` the commit it is
   at. Where git stops at a conflict or refuses, its own words are what is thrown, and the repository says by itself
   whether it is in the middle of something. */
export function take(repository: string, how: Taking, upstream: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    if (how === 'merge') await runGit(repository, 'merge', upstream);
    else if (how === 'rebase') await runGit(repository, 'rebase', upstream);
    else await runGit(repository, 'reset', 'hard', hash);
  });
}
