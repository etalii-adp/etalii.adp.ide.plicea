/* A file of a repository: both of its texts between two commits, or between a commit and what is on disk; the commits
   that changed it; and for each of its lines the commit that last changed it. Every path is from the repository's
   folder, and git is asked by the rows of the table alone. */
import { lstat, readFile, readlink } from 'node:fs/promises';
import { join } from 'node:path';
import { Refused } from '../../src/storage/backend';
import { logPart, type LogRead } from './log';
import { GitRefused, path as inRepository, runGit } from './run';

/* how large a file is shown as text at most, and how far into it what is no text is looked for, as git does */
const MOST = 1024 * 1024;
const LOOKED_AT = 8000;
export const NOT_TEXT = 'This file is not text.';
export const TOO_LARGE = 'This file is too large to be shown.';

/* one side of a difference: the text, or that there is no such file, or why its text is not shown */
export interface Side {
  text: string;
  missing: boolean;
  notText: string;
}
export const NONE: Side = { text: '', missing: true, notText: '' };
export function sideOf(bytes: Buffer): Side {
  if (bytes.length > MOST) return { text: '', missing: false, notText: TOO_LARGE };
  if (bytes.subarray(0, LOOKED_AT).includes(0)) return { text: '', missing: false, notText: NOT_TEXT };
  return { text: bytes.toString('utf8'), missing: false, notText: '' };
}

/* git's words for a file a commit does not have, which is no refusal here: that side of the difference is missing */
const NO_SUCH_FILE = /^fatal: path '.*' (?:does not exist in|exists on disk, but not in) /;

/* A file as a commit has it. The commit is asked for first: git says of a commit that is not there what it says of a
   file a commit does not have. */
async function atCommit(repository: string, at: string, file: string): Promise<Side> {
  await runGit(repository, 'log', 1, 0, at, '');
  try {
    return sideOf((await runGit(repository, 'fileAt', at, file)).bytes);
  } catch (error) {
    if (error instanceof GitRefused && NO_SUCH_FILE.test(error.words)) return NONE;
    throw error;
  }
}
/* a file as it is on disk; a link is the path it leads to, as git keeps it */
export async function onDisk(repository: string, file: string): Promise<Side> {
  const whole = join(repository, ...inRepository(file).split('/'));
  const found = await lstat(whole).catch(() => null);
  if (!found) return NONE;
  if (found.isSymbolicLink()) return { text: await readlink(whole), missing: false, notText: '' };
  if (!found.isFile()) throw new Refused('invalid', 'That is no file.');
  if (found.size > MOST) return { text: '', missing: false, notText: TOO_LARGE };
  return sideOf(await readFile(whole));
}

export interface DiffRead {
  before: Side;
  after: Side;
}
/* Both texts of a file: before as the commit `from` has it, which is the commit that is checked out where none is
   named, and after as the commit `to` has it, or as it is on disk where none is named. `previous` is the path the
   file had before, where it had another. A repository with no commit yet has nothing before. */
export async function diffOf(
  repository: string,
  file: string,
  from: string,
  to: string,
  previous: string,
  head: string,
): Promise<DiffRead> {
  const before = from || head ? await atCommit(repository, from || head, previous || file) : NONE;
  const after = to ? await atCommit(repository, to, file) : await onDisk(repository, file);
  return { before, after };
}

/* the commits of what is checked out that changed a file or a folder, the newest first, a part at a time */
export function historyOf(repository: string, file: string, after: string, limit: number): Promise<LogRead | null> {
  return logPart(repository, {
    from: 'HEAD',
    within: inRepository(file),
    author: '',
    text: '',
    since: '',
    after,
    limit,
  });
}

/* the commit that last changed a line */
export interface LineRead {
  hash: string;
  author: string;
  /* when it was made, as RFC 3339 */
  at: string;
  /* the first line of its message */
  message: string;
}
/* Reads what git says of every line (`blame --porcelain`): a line of the file starts with a tab, the line before the
   lines of a commit names it, and what is said of a commit is said once, where it comes first. */
export function parseBlame(out: string): LineRead[] {
  const commits = new Map<string, LineRead>();
  const lines: LineRead[] = [];
  let now: LineRead | undefined;
  for (const line of out.split('\n')) {
    if (line.startsWith('\t')) {
      if (now) lines.push(now);
      continue;
    }
    const named = /^([0-9a-f]{40,64}) \d+ \d+(?: \d+)?$/.exec(line);
    if (named) {
      now = commits.get(named[1]);
      if (!now) commits.set(named[1], (now = { hash: named[1], author: '', at: '', message: '' }));
      continue;
    }
    if (!now) continue;
    const space = line.indexOf(' ');
    const [key, value] = space < 0 ? [line, ''] : [line.slice(0, space), line.slice(space + 1)];
    if (key === 'author') now.author = value;
    else if (key === 'author-time') now.at = new Date(Number(value) * 1000).toISOString();
    else if (key === 'summary') now.message = value;
  }
  return lines;
}
/* each line of a file as the commit that is checked out has it, with the commit that last changed it */
export async function annotate(repository: string, file: string): Promise<LineRead[]> {
  return parseBlame((await runGit(repository, 'blame', 'HEAD', file)).out);
}
