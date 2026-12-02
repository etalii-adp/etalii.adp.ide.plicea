/* The log of the real repository (FR-034; contracts/git-concepts.md, "The Log"): a part of it at a time, with where
   each commit is drawn in the graph, a commit with its files, and what is done from a commit: cherry-pick, revert, and
   the branch that is checked out reset to it. Setting the local changes aside and putting them back around a
   cherry-pick or a revert is the shelf's, and whoever calls this does it.

   The log is kept to an author, a text or a moment here, and not by git: what a page sends is then never a pattern git
   reads, and the row of the log stays the one it is. */
import { ResetMode } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { changing, runGit } from './run';
import { filesBetween, parseCommits, parseFiles, type CommitRead, type FileRead } from './update';

/* how many commits a part has where none is asked for, and at most */
export const PART = 100;
const MOST = 500;
/* how many commits are read at a time, and at most for one part, where the log is kept to an author, a text or a
   moment: a part that found fewer says where to go on */
const READ = 500;
const SCANNED = 5000;

/* what a part of the log is asked with */
export interface LogAsk {
  /* the branch, the tag or the commit whose history it is; nothing for that of every branch and tag */
  from: string;
  /* the folder or the file whose commits they are, from the repository's folder; empty for the repository's own */
  within: string;
  /* kept to the commits of an author whose name or address holds this */
  author: string;
  /* kept to the commits whose message holds this, or whose hash starts with it */
  text: string;
  /* kept to the commits made at this moment or after it, as RFC 3339 */
  since: string;
  /* what the part before this one said to go on with */
  after: string;
  limit: number;
}
/* a commit of the log, with the lane it is drawn in and the lane the line to each of its parents runs in */
export interface Drawn extends CommitRead {
  lane: number;
  parentLanes: number[];
}
export interface LogRead {
  commits: Drawn[];
  /* what to ask the next part with; empty where this was the last */
  next: string;
}

/* Where a part starts: how many commits are before it, and the lanes of the graph as the part before left them, each
   with the commit its line goes to. A page hands it back as it was given: `<count>` or `<count>;<hash>,,<hash>`. */
interface Place {
  skip: number;
  lanes: string[];
}
export function placeOf(after: string): Place | null {
  if (!after) return { skip: 0, lanes: [] };
  const found = /^(\d{1,9})(?:;((?:(?:[0-9a-f]{4,64})?,){0,199}[0-9a-f]{4,64}))?$/.exec(after);
  return found ? { skip: Number(found[1]), lanes: found[2] === undefined ? [] : found[2].split(',') } : null;
}
const placed = (place: Place): string =>
  place.lanes.length ? `${place.skip};${place.lanes.join(',')}` : String(place.skip);

/* Draws commits into lanes, the newest first, every commit before its parents. `lanes` holds, per lane, the commit the
   line in it goes to, and is changed to what the commits leave behind. A commit is in the first lane a line to it runs
   in, and the other lines to it end there; the line to its first parent goes on in its lane, and the line to another
   parent runs in a lane to the right of it: one that goes to that parent already, or the first that is free. */
export function draw(commits: readonly CommitRead[], lanes: string[]): Drawn[] {
  const free = (from: number): number => {
    for (let lane = from; lane < lanes.length; lane++) if (!lanes[lane]) return lane;
    return Math.max(from, lanes.length);
  };
  return commits.map(commit => {
    let lane = lanes.indexOf(commit.hash);
    if (lane < 0) lane = free(0);
    for (let other = 0; other < lanes.length; other++) if (lanes[other] === commit.hash) lanes[other] = '';
    const parentLanes = commit.parents.map((parent, at) => {
      let runs = lane;
      if (at) {
        runs = lanes.findIndex((to, other) => other > lane && to === parent);
        if (runs < 0) runs = free(lane + 1);
      }
      while (lanes.length <= runs) lanes.push('');
      lanes[runs] = parent;
      return runs;
    });
    while (lanes.length && !lanes[lanes.length - 1]) lanes.pop();
    return { ...commit, lane, parentLanes };
  });
}

/* A part of the log, the newest first. Kept to nothing but a branch and a folder, it has its graph, and the next part
   goes on with it. Kept to an author, a text or a moment, the commits are read through until the part is full, the
   log ends, or enough of them were read: then the part says where to go on, also where it found none. */
export async function logPart(repository: string, ask: LogAsk): Promise<LogRead | null> {
  const place = placeOf(ask.after);
  if (!place) return null;
  const limit = Math.min(ask.limit || PART, MOST);
  const read = async (count: number, skip: number): Promise<CommitRead[]> =>
    parseCommits(
      (ask.from
        ? await runGit(repository, 'log', count, skip, ask.from, ask.within)
        : await runGit(repository, 'logAll', count, skip, ask.within)
      ).out,
    );
  const author = ask.author.trim().toLowerCase();
  const text = ask.text.trim().toLowerCase();
  const since = ask.since ? Date.parse(ask.since) : NaN;
  if (!author && !text && Number.isNaN(since)) {
    /* one more than asked for says whether there is a next part */
    const found = await read(limit + 1, place.skip);
    const lanes = [...place.lanes];
    const commits = draw(found.slice(0, limit), lanes);
    return { commits, next: found.length > limit ? placed({ skip: place.skip + limit, lanes }) : '' };
  }
  const kept = (commit: CommitRead): boolean =>
    (!author || commit.author.toLowerCase().includes(author) || commit.email.toLowerCase().includes(author)) &&
    (!text || commit.message.toLowerCase().includes(text) || commit.hash.startsWith(text)) &&
    (Number.isNaN(since) || Date.parse(commit.at) >= since);
  const commits: Drawn[] = [];
  let skip = place.skip;
  for (let scanned = 0; scanned < SCANNED; scanned += READ) {
    const found = await read(READ, skip);
    for (const [at, commit] of found.entries()) {
      if (!kept(commit)) continue;
      commits.push({ ...commit, lane: 0, parentLanes: commit.parents.map(() => 0) });
      if (commits.length === limit)
        return { commits, next: at + 1 < found.length || found.length === READ ? String(skip + at + 1) : '' };
    }
    skip += found.length;
    if (found.length < READ) return { commits, next: '' };
  }
  return { commits, next: String(skip) };
}

/* a commit with the files of a folder of the repository it changed, each by its path from that folder */
export interface CommitDetailsRead {
  commit: CommitRead;
  files: FileRead[];
  /* the branches that have it behind them, local ones and those of the remotes */
  branches: string[];
}
/* The files of a commit are what it changed beside its first parent, which for a merge is what the merge brought in;
   the first commit of a repository added every file it has. */
export async function readCommit(repository: string, hash: string, root: string): Promise<CommitDetailsRead | null> {
  const out = (await runGit(repository, 'show', hash, root)).out;
  const end = out.indexOf('\0');
  const [commit] = parseCommits(end < 0 ? out : out.slice(0, end + 1));
  if (!commit) return null;
  const inside = root ? root + '/' : '';
  const files = commit.parents.length
    ? await filesBetween(repository, commit.parents[0], commit.hash, root)
    : /* git was asked for the files of the root alone */
      parseFiles(out.slice(end + 1).replace(/^\n+/, '')).map((file): FileRead => ({
        path: file.path.slice(inside.length),
        state: file.state,
      }));
  const branches = (await runGit(repository, 'containing', commit.hash)).out.split('\n').flatMap(name => {
    const found = /^refs\/(?:heads|remotes)\/(.+)$/.exec(name.trim());
    return found && !found[1].endsWith('/HEAD') ? [found[1]] : [];
  });
  return { commit, files, branches };
}

/* applies the change of a commit on top of what is checked out, as a commit of its own */
export function cherryPick(repository: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    await runGit(repository, 'cherryPick', hash);
  });
}
/* takes the change of a commit back, as a commit of its own */
export function revert(repository: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    await runGit(repository, 'revert', hash);
  });
}

const MODES: Partial<Record<ResetMode, 'soft' | 'mixed' | 'hard'>> = {
  [ResetMode.SOFT]: 'soft',
  [ResetMode.MIXED]: 'mixed',
  [ResetMode.HARD]: 'hard',
};
export const modeOf = (mode: ResetMode): 'soft' | 'mixed' | 'hard' | undefined => MODES[mode];
/* Has the branch that is checked out be at a commit. Soft leaves the files and what git was told to commit, mixed
   leaves the files, and hard leaves neither: every change that is not committed is gone. */
export function reset(repository: string, hash: string, mode: 'soft' | 'mixed' | 'hard'): Promise<void> {
  return changing(repository, async () => {
    await runGit(repository, 'reset', mode, hash);
  });
}
