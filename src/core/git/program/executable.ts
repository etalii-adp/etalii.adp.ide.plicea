/* Which git the program runs, as IntelliJ finds and checks its Git executable (git4idea's GitExecutableManager): the
   path the administrator set in the Settings of the administration portal, or else the git on the PATH, or else git
   where its installer puts it on Windows and macOS, which a program started from the desktop does not always have on its
   PATH. Each is asked for its version, and the first that answers is the one the program runs from then on. What is
   wrong is said in words: none is found, the one that was set cannot be run, or it is older than the program needs.

   What a git said of its version is kept in git-versions.yaml beside that, with when its file was last written: the
   program asks it of the same file once, and not at every start (a start of git takes up to 0.4 seconds on Windows).

   The path that was set is kept in git.yaml in the settings folder of the program, beside the settings of the host
   instance, and never in a repository. */
import { execFile } from 'node:child_process';
import { delimiter, isAbsolute, join, win32 } from 'node:path';
import { parse, stringify } from 'yaml';
import { type Environment, environment } from '../../environment';
import { ignored } from '../../log';
import { gitHost } from '../port';
import { realpath, statIfThere } from '../../files';

/* the file that keeps the path of git the administrator set */
export const GIT_SETTINGS = 'git.yaml';
/* the file that keeps what each git that was asked said of its version */
export const GIT_VERSIONS = 'git-versions.yaml';
export const NO_GIT = 'git is not installed on this computer, or not where the program finds it.';

/* the oldest git the program works with: merge-tree --write-tree is of 2.38 */
export const OLDEST = [2, 38] as const;
/* why a git that says this of its version cannot be asked; empty where it can */
export function tooOld(version: string): string {
  const [, major, minor] = /(?<!\d)(\d+)\.(\d+)/.exec(version) ?? [];
  if (major === undefined) {
    return 'The git on this computer does not say which version it is.';
  }
  const old = Number(major) < OLDEST[0] || (Number(major) === OLDEST[0] && Number(minor) < OLDEST[1]);
  return old
    ? `The git on this computer is ${major}.${minor}. The program needs git ${OLDEST.join('.')} or newer.`
    : '';
}

/* what is known of the git the program runs */
export interface GitExecutable {
  /* the path the administrator set; empty where the program finds git itself */
  path: string;
  /* the git that runs: its path, or "git" for the one on the PATH; empty where none can be run */
  found: string;
  /* what it says of its version, as "2.47.1" */
  version: string;
  /* why no git can be run, or why the one that runs will not do; empty where all is well */
  problem: string;
}

/* the path that was set, and the git that is run: "git" until one was looked for */
let set = '';
let running = 'git';
/* what is run in place of git: the git that was found */
export const gitCommand = (): string => running;
/* what was last found, for whoever asks before it is looked for again */
let last: GitExecutable | undefined;
/* told when the git that runs changed, so that what was read of git is read again */
const changedListeners = new Set<() => void>();
export const onGitChanged = (listener: () => void): (() => void) => {
  changedListeners.add(listener);
  return () => changedListeners.delete(listener);
};

/* Where else git is, besides the PATH, on a system whose installers put it in a place a program started from the
   desktop does not always have on its PATH: Git for Windows for every user and for one (/CURRENTUSER), and Homebrew
   and the Command Line Tools on macOS. Linux has it on the PATH. */
export function placesOf(platform: string, env: Record<string, string | undefined>): string[] {
  if (platform === 'win32') {
    return [
      env.ProgramFiles,
      env['ProgramFiles(x86)'],
      env.ProgramW6432,
      env.LOCALAPPDATA && win32.join(env.LOCALAPPDATA, 'Programs'),
    ]
      .filter((folder): folder is string => !!folder)
      .map(folder => win32.join(folder, 'Git', 'cmd', 'git.exe'))
      .filter((place, at, all) => all.indexOf(place) === at);
  }
  if (platform === 'darwin') {
    return ['/opt/homebrew/bin/git', '/usr/local/bin/git', '/usr/bin/git'];
  }
  return [];
}

/* ---- the versions that are known ---------------------------------------------------------------------------------- */

/* what a git said of its version, and how its file was then */
interface KnownVersion {
  version: string;
  written: number;
  size: number;
}
/* by the file that is run, as it really is */
let known = new Map<string, KnownVersion>();
/* the settings folder they are kept in; empty where they are kept for as long as the program runs */
let knownIn = '';

/* The file a command runs, and how it is now; undefined where it is not found, and for the git of macOS itself, which
   only hands on to the one that xcode-select chose and stays the same file when that is another. */
async function fileOf(
  command: string,
  env: Environment = environment(),
): Promise<{ file: string; written: number; size: number } | undefined> {
  const windows = process.platform === 'win32';
  const places = isAbsolute(command)
    ? [command]
    : (env.PATH ?? env.Path ?? '')
        .split(delimiter)
        .map(folder => folder.replace(/^"(.*)"$/, '$1'))
        .filter(isAbsolute)
        .flatMap(folder => (windows ? ['.com', '.exe'] : ['']).map(end => join(folder, command + end)));
  for (const place of places) {
    const about = await statIfThere(place);
    if (!about?.isFile() || (!windows && !(about.mode & 0o111))) {
      continue;
    }
    if (process.platform === 'darwin' && place === '/usr/bin/git') {
      return undefined;
    }
    return { file: await realpath(place).catch(() => place), written: about.mtimeMs, size: about.size };
  }
  return undefined;
}
/* What the git a command runs said of its version, where it was asked before and its file is the same since;
   undefined where it has to be asked. */
export async function knownVersion(command: string): Promise<string | undefined> {
  if (!known.size) {
    return undefined;
  }
  const now = await fileOf(command);
  const then = now && known.get(now.file);
  return then && then.written === now.written && then.size === now.size ? then.version : undefined;
}
/* reads what is known of the versions from the settings folder, and keeps it there from then on */
export async function knowVersionsIn(settingsFolder: string): Promise<void> {
  known = new Map();
  knownIn = settingsFolder;
  const text = await gitHost().read(join(settingsFolder, GIT_VERSIONS));
  if (!text) {
    return;
  }
  try {
    const kept: unknown = parse(text);
    for (const one of Array.isArray(kept) ? (kept as Array<(Partial<KnownVersion> & { file?: unknown }) | null>) : []) {
      if (
        typeof one?.file === 'string' &&
        typeof one.version === 'string' &&
        typeof one.written === 'number' &&
        typeof one.size === 'number'
      ) {
        known.set(one.file, { version: one.version, written: one.written, size: one.size });
      }
    }
  } catch (error) {
    /* a file that cannot be read says nothing: git is asked, and the file is written anew */ ignored('git/executable')(
      error,
    );
  }
}
async function keepVersion(at: { file: string; written: number; size: number }, version: string): Promise<void> {
  const { file, written, size } = at;
  known.set(file, { version, written, size });
  if (!knownIn) {
    return;
  }
  const all = [...known].map(([path, one]) => ({ file: path, ...one }));
  await gitHost()
    .write(
      join(knownIn, GIT_VERSIONS),
      `# What each git Plicea ran said of its version, and how its file was then: it is asked again once that changed.\n${stringify(all)}`,
    )
    .catch(ignored('git/program/executable'));
}

/* what a git says of its version, or why it cannot be run, and keeps the version. With trusting, what is known of the
   same file is taken for it and nothing is run. */
async function versionOf(command: string, trusting: boolean): ReturnType<typeof askedVersion> {
  const before = trusting ? await knownVersion(command) : undefined;
  if (before !== undefined) {
    return { version: before };
  }
  /* how the file is, is read before it is run, so that one that is replaced meanwhile is asked the next time */
  const at = await fileOf(command);
  const said = await askedVersion(command);
  if (at && 'version' in said) {
    await keepVersion(at, said.version);
  }
  return said;
}

/* asks a git for its version: execFile with no shell, as every git the program runs */
function askedVersion(command: string): Promise<{ version: string } | { why: string; missing: boolean }> {
  return new Promise(done => {
    execFile(
      command,
      ['--version'],
      { timeout: 20_000, windowsHide: true, env: { ...environment(), GIT_TERMINAL_PROMPT: '0' } },
      (error, out, err) => {
        if (!error) {
          done({ version: String(out).trim() });
          return;
        }
        const code = (error as NodeJS.ErrnoException).code;
        const said = String(err || '').trim();
        done({
          why: code === 'ENOENT' ? 'There is no program there.' : said || error.message,
          missing: code === 'ENOENT' || code === 'EACCES',
        });
      },
    );
  });
}
const numberOf = (said: string): string => /(?<!\d)(\d+\.\d+(?:\.\d+)?)/.exec(said)?.[1] ?? said;

/* Looks at a git: the one at path where a path is given, else the first that answers of the one on the PATH and the
   places of the system. Nothing is kept but their versions, which are asked of each unless trusting says that what is
   known of the same file will do. */
export async function lookFor(
  path: string,
  platform: string = process.platform,
  env: Environment = environment(),
  trusting = false,
): Promise<GitExecutable> {
  if (path) {
    const at = await versionOf(path, trusting);
    if ('why' in at) {
      return { path, found: '', version: '', problem: `${path} cannot be run as git. ${at.why}` };
    }
    return { path, found: path, version: numberOf(at.version), problem: tooOld(at.version) };
  }
  let firstOld: GitExecutable | undefined;
  for (const command of ['git', ...placesOf(platform, env)]) {
    const at = await versionOf(command, trusting);
    if ('why' in at) {
      continue;
    }
    const found = { path, found: command, version: numberOf(at.version), problem: tooOld(at.version) };
    if (!found.problem) {
      return found;
    }
    firstOld ??= found;
  }
  return firstOld ?? { path, found: '', version: '', problem: NO_GIT };
}

/* Looks for git again, with the path that is set, and runs what it finds from then on. */
export async function findGit(trusting = false): Promise<GitExecutable> {
  const now = await lookFor(set, process.platform, environment(), trusting);
  const before = running;
  running = now.found || set || 'git';
  last = now;
  if (running !== before) {
    for (const listener of changedListeners) {
      listener();
    }
  }
  return now;
}
/* what was found last, looked for where it never was */
export const gitNow = async (): Promise<GitExecutable> => last ?? findGit();

/* reads the path that was set, from the settings folder */
export async function readGitPath(settingsFolder: string): Promise<string> {
  const text = await gitHost().read(join(settingsFolder, GIT_SETTINGS));
  if (!text) {
    return '';
  }
  try {
    const kept = parse(text) as { path?: unknown } | null;
    return typeof kept?.path === 'string' ? kept.path.trim() : '';
  } catch {
    return '';
  }
}
/* takes the path that is set, as read or as the administrator set it, and looks for git with it; trusting is for the
   start of the program, which asks no git for a version that is known */
export async function useGitPath(path: string, trusting = false): Promise<GitExecutable> {
  set = path.trim();
  return findGit(trusting);
}
/* keeps a path of git in the settings folder (empty: the program finds git itself), and runs that git */
export async function setGitPath(settingsFolder: string, path: string): Promise<GitExecutable> {
  const trimmed = path.trim();
  await gitHost().write(
    join(settingsFolder, GIT_SETTINGS),
    `# The git Plicea runs, as the Settings of its administration portal set it; empty for the one it finds.\n${stringify({ path: trimmed })}`,
  );
  return useGitPath(trimmed);
}
