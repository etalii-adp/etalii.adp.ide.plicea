/* What the browser's git is handed, and what every question reads of a repository with isomorphic-git: its commits,
   their trees, the folder's files and what is ignored (etalii.adp spec 105, contracts/browser-git.md; spec 109,
   contracts/git-questions.md). */
import git from 'isomorphic-git';
import type { RunnerFs } from './file-system';
import type { Credentials } from './credentials';
import { GitRefused, type GitRow } from '../program/run';
import type { AnswerOf, CommitRead } from '../port';
import { ChangeState } from '../../storage/gen/adp/storage/v1/git_pb';

export interface BrowserGitSettings {
  fs: RunnerFs;
  /** how isomorphic-git reaches a repository over HTTP */
  http?: Parameters<typeof git.fetch>[0]['http'];
  /** the repository's address as the program shows it, which is GitHub's */
  address: string;
  /** where a fetch of that address goes instead: the relay */
  through?: string;
  /** what every request to the relay carries (an `Origin` in the tests) */
  headers?: Record<string, string>;
  /** the time of a commit: now, unless a test pins it */
  now?: () => Date;
  /** what isomorphic-git says it is */
  version?: string;
  /** who commits where a repository names nobody, as git's global configuration says it: the online version's visitor */
  identity?: { name: string; email: string };
  /** the relay's address, whose second passage takes a visitor's push of their own repository (spec 106) */
  relay?: string;
  /** the tokens a visitor pushes with */
  credentials?: Credentials;
  /* how a time in UTC ends: "Z" as newer git prints it (2.56 does), or "+00:00" as older git does (2.43) */
  utc?: 'Z' | '+00:00';
}

/* the rows git answers outside a repository: what it is, where one is, and making one */
export const OUTSIDE: ReadonlySet<GitRow> = new Set<GitRow>([
  'version',
  'where',
  'clone',
  'cloneBare',
  'init',
  'checkName',
]);

/** What the online version cannot do in a browser (FR-004). */
export const NOT_HERE = 'This is not available in the online version: it keeps its repository in this browser.';
/** What would send something to the repository (FR-019). */
export const SENDS_NOTHING =
  'The online version keeps its commits in this browser and sends nothing to the repository.';

export const NOT_AVAILABLE: readonly GitRow[] = ['rebase', 'rebaseGoing', 'mergePreview'];

export const refuse = (words: string, code = 128): never => {
  throw new GitRefused(words, code);
};
export const ZERO = '0'.repeat(40);
export const short = (oid: string): string => oid.slice(0, 7);
export const mode = (value: number): string => value.toString(8).padStart(6, '0');

export interface Leaf {
  mode: number;
  oid: string;
}
/* whether two are one file with one content */
export const sameLeaf = (a: Leaf | undefined, b: Leaf | undefined): boolean => a?.oid === b?.oid && a?.mode === b?.mode;
/* every file of a tree by its path */
/* the tree with no file in it, as every git knows it without keeping it: what a commit without a parent is compared with */
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/* The files of a commit's tree, by path, below a folder of it. The repository is handed over with its cache: without one
   isomorphic-git reads and checks the whole packfile again for every folder. */
export async function filesOf(
  at: { fs: RunnerFs; dir: string; cache: object },
  oid: string,
  within = '',
): Promise<Map<string, Leaf>> {
  const files = new Map<string, Leaf>();
  const walk = async (tree: string, prefix: string): Promise<void> => {
    const { tree: entries } = await git.readTree({ ...at, oid: tree });
    for (const entry of entries) {
      const path = prefix + entry.path;
      if (entry.type === 'tree') {
        if (!within || (within + '/').startsWith(path + '/') || path.startsWith(within + '/')) {
          await walk(entry.oid, path + '/');
        }
      } else if (!within || path.startsWith(within + '/')) {
        files.set(path, { mode: Number.parseInt(entry.mode, 8), oid: entry.oid });
      }
    }
  };
  await walk(oid, '');
  return files;
}

export interface Who {
  name: string;
  email: string;
  timestamp: number;
  timezoneOffset: number;
}
export interface Commit {
  oid: string;
  parents: string[];
  author: Who;
  committer: Who;
  message: string;
  tree: string;
}

/* a time as git's strict ISO 8601 says it, in the zone it was written in */
export function iso(who: Who, utc: 'Z' | '+00:00' = 'Z'): string {
  const offset = -who.timezoneOffset;
  if (offset === 0) {
    return new Date(who.timestamp * 1000).toISOString().slice(0, 19) + utc;
  }
  const local = new Date((who.timestamp + offset * 60) * 1000).toISOString().slice(0, 19);
  const sign = offset < 0 ? '-' : '+';
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0');
  return `${local}${sign}${hours}:${minutes}`;
}
/* a commit as the port answers it, with the parents it is shown with */
export const commitRead = (commit: Commit, parents = commit.parents, utc?: 'Z' | '+00:00'): CommitRead => ({
  hash: commit.oid,
  short: short(commit.oid),
  parents,
  author: commit.author.name,
  email: commit.author.email,
  at: iso(commit.author, utc),
  committer: commit.committer.name,
  committed: iso(commit.committer, utc),
  message: commit.message.replace(/(?<!\n)\n+$/, ''),
});
/* The state of a file by its two letters, as git's status has them: what is staged, then what is in the folder. A file
   that is gone is deleted whatever was staged of it; one that git was told of and has no commit of is added. */
export function stateOf(xy: string): ChangeState {
  if (xy.includes('D')) {
    return ChangeState.DELETED;
  }
  if (xy.includes('A')) {
    return ChangeState.ADDED;
  }
  return ChangeState.MODIFIED;
}
export const byPath = <T extends { path: string }>(a: T, b: T): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

/* what answers a question: handed the folder and what the question takes, as the table checked it */
export type Answering = { [N in GitRow]?: (dir: string, values: readonly unknown[]) => Promise<AnswerOf<N>> };
