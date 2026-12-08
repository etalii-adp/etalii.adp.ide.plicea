/* The details of git the administrator sees of a repository (spec 101, FR-031; research R13). git is asked for exactly
   what is shown and nothing else, through the table that runs git (src/git/program/run.ts): the names of the remotes
   and the address of each, what is checked out, the last commit, ahead and behind, the changed files counted, and the
   branches. The configuration of a repository is never read as text and never listed, and no credential is asked
   for; every address goes through shownAddress, which takes out of it what authenticates (FR-034, FR-035). */
import { realpath } from 'node:fs/promises';
import { GitRefused, runGit } from '../../../git/program/run';

export interface Remote {
  readonly name: string;
  /* where it is fetched from and pushed to, each without what authenticates; empty where git names none */
  readonly fetch: string;
  readonly push: string;
}
export interface LastCommit {
  readonly hash: string;
  readonly author: string;
  /* as ISO 8601, in the zone the author wrote it in */
  readonly date: string;
  readonly subject: string;
}
export type RepositoryDetails =
  | { readonly repository: false }
  | {
      readonly repository: true;
      readonly remotes: readonly Remote[];
      /* the branch, else the tag, else the commit as git abbreviates it; a commit with no name where there is none */
      readonly checkedOut: { readonly kind: 'branch' | 'tag' | 'commit'; readonly name: string };
      /* none in a repository that has no commit yet */
      readonly lastCommit: LastCommit | undefined;
      /* the branch it follows, and how many commits it is ahead of it and behind; none and 0 where it follows none */
      readonly upstream: string;
      readonly ahead: number;
      readonly behind: number;
      /* how many files differ from the last commit, those git does not track yet with them */
      readonly changedFiles: number;
      readonly branches: readonly string[];
    };

/* An address of a remote as it is shown: without the name, the password and the token it carries.

   - On the web, and on every way to a server but ssh, everything before the host goes: a name there is often a token.
     What follows a `?` or a `#` goes as well, where a token is sometimes kept.
   - With ssh the name stays, which is who git signs in as and no secret (`git@`); a password goes.
   - The short form of ssh (`git@host:path`) is as it is; a name with a password before the host goes whole.
   - A folder of the computer is as it is.
   - What runs a command (`ext::`, `fd::`) or is nothing shows as nothing. */
export function shownAddress(address: string): string {
  const given = address.trim();
  if (!given || /[\0-\x1f\x7f]/.test(given) || /^[A-Za-z0-9+.-]+::/.test(given)) return '';
  const way = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)(.*)$/.exec(given);
  if (way) {
    const [, scheme, authority, rest] = way;
    if (scheme.toLowerCase() === 'file') return given;
    const at = authority.lastIndexOf('@');
    const host = authority.slice(at + 1);
    const who = at < 0 ? '' : authority.slice(0, at);
    const ssh = /^(?:ssh|git\+ssh|ssh\+git)$/i.test(scheme);
    const name = ssh && who ? who.split(':')[0] : '';
    return `${scheme}://${name ? name + '@' : ''}${host}${rest.replace(/[?#].*$/, '')}`;
  }
  /* a path of Windows, and a path that names a folder first, are folders */
  if (/^[A-Za-z]:[\\/]/.test(given) || /^[./\\~]/.test(given)) return given;
  /* the short form of ssh: [name@]host:path, where nothing before the colon is a folder */
  const short = /^([^/\\]*?)@([^/\\:@]+):(.*)$/.exec(given);
  if (short) {
    const [, who, host, path] = short;
    return who.includes(':') || who.includes('@') ? `${host}:${path}` : `${who}@${host}:${path}`;
  }
  return given;
}

/* the first line of what git wrote */
const line = (out: string): string => out.split('\n')[0].trim();
/* how many files a status names: one for each entry, where a renamed file is one entry with two paths */
function changed(status: string): number {
  const parts = status.split('\0');
  let count = 0;
  for (let at = 0; at < parts.length; at++) {
    const kind = parts[at].slice(0, 2);
    if (kind === '1 ' || kind === 'u ' || kind === '? ') count++;
    else if (kind === '2 ') {
      count++;
      at++;
    }
  }
  return count;
}

/* What git says of the repository whose folder this is. A folder that is none, that is not there, or that is only a
   folder in a repository around it, holds no repository; so does a computer without git. */
export async function detailsOf(folder: string): Promise<RepositoryDetails> {
  try {
    const top = line((await runGit(folder, 'where')).out);
    if ((await realpath(top)) !== (await realpath(folder))) return { repository: false };
  } catch (error) {
    /* a folder that is not there cannot be started in, which is no refusal of git's */
    if (error instanceof GitRefused || (error as NodeJS.ErrnoException | null)?.code === 'ENOENT')
      return { repository: false };
    throw error;
  }

  /* What is asked of git is asked at the same time where one answer does not wait for another: a start of git is
     about 70 ms on Windows, and ten of them one after the other were most of the two seconds a workspace has to show
     its repositories in (record of spec 101, section 6). */
  const remotesOf = async (): Promise<Remote[]> => {
    const names = (await runGit(folder, 'remotes')).out.split('\n').filter(Boolean).sort();
    /* a name the table does not take as a remote's is shown with no address rather than handed to git */
    const address = (name: string, push: boolean): Promise<string> =>
      runGit(folder, 'remoteAddress', name, push).then(
        ran => shownAddress(line(ran.out)),
        () => '',
      );
    return Promise.all(
      names.map(async name => {
        const [fetch, push] = await Promise.all([address(name, false), address(name, true)]);
        return { name, fetch, push };
      }),
    );
  };
  const [remotes, lastRan, branchRan, refsRan, statusRan] = await Promise.all([
    remotesOf(),
    runGit(folder, 'lastCommit'),
    runGit(folder, 'headBranch'),
    runGit(folder, 'refs'),
    runGit(folder, 'status', ''),
  ]);

  const last = lastRan.out.trim().split('\x1f');
  const lastCommit: LastCommit | undefined =
    last.length === 5 ? { hash: last[0], author: last[2], date: last[3], subject: last[4] } : undefined;

  const branch = line(branchRan.out);
  const tag = branch || !lastCommit ? '' : line((await runGit(folder, 'headTag')).out);
  const checkedOut = branch
    ? ({ kind: 'branch', name: branch } as const)
    : tag
      ? ({ kind: 'tag', name: tag } as const)
      : ({ kind: 'commit', name: lastCommit ? last[1] : '' } as const);

  /* the branches, and the one the checked-out branch follows */
  const branches: string[] = [];
  let upstream = '';
  for (const entry of refsRan.out.split('\n').filter(Boolean)) {
    const [name, , , , follows, , head] = entry.split('\0');
    if (!name.startsWith('refs/heads/')) continue;
    branches.push(name.slice('refs/heads/'.length));
    if (head === '*') upstream = follows;
  }
  branches.sort();
  let [ahead, behind] = [0, 0];
  if (upstream)
    try {
      [ahead, behind] = line((await runGit(folder, 'aheadBehind', upstream)).out)
        .split(/\s+/)
        .map(Number);
    } catch {
      /* the branch it follows is gone from the clone: it is ahead of and behind nothing */
      upstream = '';
    }

  const changedFiles = changed(statusRan.out);
  return { repository: true, remotes, checkedOut, lastCommit, upstream, ahead, behind, changedFiles, branches };
}
