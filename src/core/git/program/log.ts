/* The log of the real repository (FR-034; contracts/git-concepts.md, "The Log"): a part of it at a time, with where
   each commit is drawn in the graph, a commit with its files, and what is done from a commit: cherry-pick, revert, and
   the branch that is checked out reset to it. Setting the local changes aside and putting them back around a
   cherry-pick or a revert is the shelf's, and whoever calls this does it.

   The log is kept to an author, a text or a moment here, and not by git: what a page sends is then never a pattern git
   reads, and the row of the log stays the one it is. */
import { ResetMode } from '../../storage/gen/adp/storage/v1/git_pb';
import { changing } from './run';
import { filesBetween, type CommitRead, type FileRead } from './update';
import { git } from './answers';
import { present } from '../../platform/present';
import { inProject, rootIn, type Within } from './within';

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
/* Where the log goes on from: how many commits to skip and the lanes they were drawn in, read from what a page sent;
   nothing where that is not one. */
export function placeOf(after: string): Place | null {
  if (!after) {
    return { skip: 0, lanes: [] };
  }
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
    for (let lane = from; lane < lanes.length; lane++) {
      if (!lanes[lane]) {
        return lane;
      }
    }
    return Math.max(from, lanes.length);
  };
  return commits.map(commit => {
    let lane = lanes.indexOf(commit.hash);
    if (lane < 0) {
      lane = free(0);
    }
    for (let other = 0; other < lanes.length; other++) {
      if (lanes[other] === commit.hash) {
        lanes[other] = '';
      }
    }
    const parentLanes = commit.parents.map((parent, at) => {
      let runs = lane;
      if (at) {
        runs = lanes.findIndex((to, other) => other > lane && to === parent);
        if (runs < 0) {
          runs = free(lane + 1);
        }
      }
      while (lanes.length <= runs) {
        lanes.push('');
      }
      lanes[runs] = parent;
      return runs;
    });
    while (lanes.length && !lanes[lanes.length - 1]) {
      lanes.pop();
    }
    return { ...commit, lane, parentLanes };
  });
}

/* A part of the log, the newest first. Kept to nothing but a branch and a folder, it has its graph, and the next part
   goes on with it. Kept to an author, a text or a moment, the commits are read through until the part is full, the
   log ends, or enough of them were read: then the part says where to go on, also where it found none. */
export async function logPart(repository: string, ask: LogAsk): Promise<LogRead | null> {
  const place = placeOf(ask.after);
  if (!place) {
    return null;
  }
  const limit = Math.min(ask.limit || PART, MOST);
  const read = async (count: number, skip: number): Promise<CommitRead[]> =>
    ask.from
      ? git().log(repository, count, skip, ask.from, ask.within)
      : git().logAll(repository, count, skip, ask.within);
  const author = ask.author.trim().toLowerCase();
  const text = ask.text.trim().toLowerCase();
  const since = ask.since ? Date.parse(ask.since) : Number.NaN;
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
      if (!kept(commit)) {
        continue;
      }
      commits.push({ ...commit, lane: 0, parentLanes: commit.parents.map(() => 0) });
      if (commits.length === limit) {
        return { commits, next: at + 1 < found.length || found.length === READ ? String(skip + at + 1) : '' };
      }
    }
    skip += found.length;
    if (found.length < READ) {
      return { commits, next: '' };
    }
  }
  return { commits, next: String(skip) };
}

/* ---- the log of several repositories in one list (FR-041; contracts/git-concepts.md, "Several repositories") ------- */

/* one repository of such a log: where it is read, and what of it */
export interface RootAsk {
  repository: string;
  from: string;
  within: string;
}
/* a commit of such a log, with the root it is of: its place among the roots that were asked */
export interface DrawnOf extends Drawn {
  root: number;
}
export interface LogOfRoots {
  commits: DrawnOf[];
  next: string;
}
/* reads commits of one root, the newest first: so many, after so many */
export type Reader = (count: number, skip: number) => Promise<CommitRead[]>;

/* Where a part of such a log starts: for each root how many of its commits are before it, and the lanes of the graph,
   each with the commit its line goes to and the root that commit is of, since two roots may have a commit by one
   hash. A page hands it back as it was given: `r<count>,<count>` or `r<count>,<count>;<root>.<hash>,,<root>.<hash>`. */
interface Places {
  skips: number[];
  lanes: string[];
}
const PLACES = /^r(\d{1,9}(?:,\d{1,9}){0,255})(?:;((?:(?:\d{1,3}\.[0-9a-f]{4,64})?,){0,199}\d{1,3}\.[0-9a-f]{4,64}))?$/;
/* Where the log of several roots goes on from, one skip for each root, read from what a page sent; nothing where
   that is not one. */
export function placesOf(after: string, roots: number): Places | null {
  if (!after) {
    return { skips: new Array<number>(roots).fill(0), lanes: [] };
  }
  const found = PLACES.exec(after);
  if (!found) {
    return null;
  }
  const skips = found[1].split(',').map(Number);
  return skips.length === roots ? { skips, lanes: found[2] === undefined ? [] : found[2].split(',') } : null;
}

/* what one root has for a part */
interface Had {
  /* its commits, each with how many commits of the root are before the one after it */
  found: Array<{ commit: CommitRead; after: number }>;
  /* how far it was read, and whether that is where it ends */
  reached: number;
  ended: boolean;
  /* the moment of the last commit that was read of it: what it has further is not newer */
  last: number;
}
const momentOf = (commit: CommitRead | undefined): number => (commit && Date.parse(commit.committed)) || 0;
/* The commits one root has for a part: as many as the part takes and one more, or, where the log is kept to an
   author, a text or a moment, the ones that are kept among those read through, until there are enough of them, the
   root ends, or enough of it was read. */
async function had(read: Reader, skip: number, limit: number, kept?: (commit: CommitRead) => boolean): Promise<Had> {
  if (!kept) {
    const commits = await read(limit + 1, skip);
    return {
      found: commits.map((commit, at) => ({ commit, after: skip + at + 1 })),
      reached: skip + commits.length,
      ended: commits.length <= limit,
      last: momentOf(commits[commits.length - 1]),
    };
  }
  const found: Had['found'] = [];
  let reached = skip;
  let last = 0;
  for (let scanned = 0; scanned < SCANNED; scanned += READ) {
    const commits = await read(READ, reached);
    for (const [at, commit] of commits.entries()) {
      if (!kept(commit)) {
        continue;
      }
      found.push({ commit, after: reached + at + 1 });
      if (found.length === limit) {
        return {
          found,
          reached: reached + at + 1,
          ended: at + 1 === commits.length && commits.length < READ,
          last: momentOf(commit),
        };
      }
    }
    reached += commits.length;
    last = momentOf(commits[commits.length - 1]) || last;
    if (commits.length < READ) {
      return { found, reached, ended: true, last };
    }
  }
  return { found, reached, ended: false, last };
}

/* A part of the log of several roots, the newest commit first whichever root it is of, by when it was committed, which
   is what git has the log of one root in order by, and the commits of a root in the order its own log has them. Each root is read from where the part before left it. A root that has more than was
   read of it may have a commit that is newer than the next one of another root: the part ends there, also with fewer
   commits than it takes or with none, and says where to go on. Kept to nothing, the part has its graph: the lines of
   a root connect its own commits, in the lanes the other roots leave free. */
export async function partOfRoots(
  readers: readonly Reader[],
  ask: Pick<LogAsk, 'author' | 'text' | 'since' | 'after' | 'limit'>,
): Promise<LogOfRoots | null> {
  const places = placesOf(ask.after, readers.length);
  if (!places) {
    return null;
  }
  const limit = Math.min(ask.limit || PART, MOST);
  const author = ask.author.trim().toLowerCase();
  const text = ask.text.trim().toLowerCase();
  const since = ask.since ? Date.parse(ask.since) : Number.NaN;
  const whole = !author && !text && Number.isNaN(since);
  const kept = whole
    ? undefined
    : (commit: CommitRead): boolean =>
        (!author || commit.author.toLowerCase().includes(author) || commit.email.toLowerCase().includes(author)) &&
        (!text || commit.message.toLowerCase().includes(text) || commit.hash.startsWith(text)) &&
        (Number.isNaN(since) || Date.parse(commit.at) >= since);
  const roots = await Promise.all(readers.map((read, root) => had(read, places.skips[root], limit, kept)));
  const at = roots.map(() => 0);
  const taken: Array<CommitRead & { root: number }> = [];
  while (taken.length < limit) {
    let pick = -1;
    let newest = -Infinity;
    for (const [root, one] of roots.entries()) {
      const head = one.found[at[root]];
      if (head && momentOf(head.commit) > newest) {
        [pick, newest] = [root, momentOf(head.commit)];
      }
    }
    if (pick < 0) {
      break;
    }
    if (roots.some((one, root) => at[root] === one.found.length && !one.ended && one.last > newest)) {
      break;
    }
    taken.push({ ...roots[pick].found[at[pick]++].commit, root: pick });
  }
  /* a root is read on at the next commit it has for the log, and where it has none, where its reading ended */
  const skips = roots.map((one, root) => (at[root] === one.found.length ? one.reached : one.found[at[root]].after - 1));
  const more = roots.some((one, root) => at[root] < one.found.length || !one.ended);
  const lanes = [...places.lanes];
  /* a commit is drawn as that of its root: a line of one root never goes to a commit of another */
  const of = (root: number, hash: string): string => `${root}.${hash}`;
  const commits: DrawnOf[] = whole
    ? draw(
        taken.map(commit => ({
          ...commit,
          hash: of(commit.root, commit.hash),
          parents: commit.parents.map(parent => of(commit.root, parent)),
        })),
        lanes,
      ).map((drawn, nth) => ({ ...taken[nth], lane: drawn.lane, parentLanes: drawn.parentLanes }))
    : taken.map(commit => ({ ...commit, lane: 0, parentLanes: commit.parents.map(() => 0) }));
  return {
    commits,
    next: more ? `r${skips.join(',')}` + (whole && lanes.length ? ';' + lanes.join(',') : '') : '',
  };
}
/* A part of the log of several repositories, each read from its own folder. A root that has nothing for this log, as
   one git cannot be asked of or one a file the log is kept to is not of, is asked as none: it keeps its place among
   the roots, and has no commit. */
export function logOfRoots(
  roots: ReadonlyArray<RootAsk | null>,
  ask: Pick<LogAsk, 'author' | 'text' | 'since' | 'after' | 'limit'>,
): Promise<LogOfRoots | null> {
  return partOfRoots(
    roots.map(
      (root): Reader =>
        async (count, skip) =>
          root
            ? root.from
              ? git().log(root.repository, count, skip, root.from, root.within)
              : git().logAll(root.repository, count, skip, root.within)
            : [],
    ),
    ask,
  );
}

/* a commit with the files of a folder of the repository it changed, each by its path from that folder */
export interface CommitDetailsRead {
  commit: CommitRead;
  files: FileRead[];
  /* the branches that have it behind them, local ones and those of the remotes */
  branches: string[];
}
/* The commits that were read by their whole hash, with their files: every window that shows a commit asks for it
   again whenever git says something new, and git was started twice for each (record of spec 101, section 6). The
   branches that have a commit behind them are asked every time. */
const COMMITS_KEPT = 200;
const commitsRead = new Map<string, Pick<CommitDetailsRead, 'commit' | 'files'>>();
async function commitWithFiles(
  repository: string,
  hash: string,
  root: Within,
): Promise<Pick<CommitDetailsRead, 'commit' | 'files'> | null> {
  const shown = await git().show(repository, hash, rootIn(root));
  const { commit } = shown;
  if (!commit) {
    return null;
  }
  const named = inProject(root);
  const files = commit.parents.length
    ? await filesBetween(repository, commit.parents[0], commit.hash, root)
    : /* git was asked for the files of the root alone */
      shown.files.flatMap((file): FileRead[] => {
        const path = named(file.path);
        return path === undefined ? [] : [{ path, state: file.state }];
      });
  return { commit, files };
}
/* The files of a commit are what it changed beside its first parent, which for a merge is what the merge brought in;
   the first commit of a repository added every file it has. */
export async function readCommit(repository: string, hash: string, root: Within): Promise<CommitDetailsRead | null> {
  const key = JSON.stringify([repository, root, hash]);
  const read = commitsRead.get(key) ?? (await commitWithFiles(repository, hash, root));
  if (!read) {
    return null;
  }
  const { commit, files } = read;
  /* a commit that is named by its whole hash is the same commit with the same files whenever it is asked for */
  if (hash === commit.hash && !commitsRead.has(key)) {
    if (commitsRead.size >= COMMITS_KEPT) {
      commitsRead.delete(present(commitsRead.keys().next().value, 'commitsRead.keys().next().value'));
    }
    commitsRead.set(key, read);
  }
  const branches = await git().containing(repository, commit.hash);
  return { commit, files, branches };
}

/* applies the change of a commit on top of what is checked out, as a commit of its own */
export function cherryPick(repository: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    await git().cherryPick(repository, hash);
  });
}
/* takes the change of a commit back, as a commit of its own */
export function revert(repository: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    await git().revert(repository, hash);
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
    await git().reset(repository, mode, hash);
  });
}
