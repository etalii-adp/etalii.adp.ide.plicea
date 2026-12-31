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
import type { GitRow, GitRows } from '../port';
import { ignored, log } from '../../log';
import { environment, gitTraceSet } from '../../environment';
import { type Row, TABLE } from './run/table';
import { invalid } from './run/arguments';
import { drop } from '../../platform/drop';
import { execFile } from 'node:child_process';
import { NO_GIT, gitCommand } from './executable';
import { namesIn } from '../../platform/fields';
import { appendFileSync } from '../../files';
export { ref, hash, rev, count, path } from './run/arguments';
export { address, COMMIT_FORMAT, CHANGES_START, CHANGES_FORMAT, REF_FORMAT } from './run/table';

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
  readonly words: string;
  readonly code: number | null;
  /* true where there is no git to run */
  readonly missing: boolean;

  constructor(words: string, code: number | null, missing = false) {
    super(words);
    this.words = words;
    this.code = code;
    this.missing = missing;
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
/* Where the environment names a file with PLICEA_GIT_TRACE, every start of git is written there with how long it took,
   and what the watcher of a repository's state heard and did: for finding out where the time between a change and
   the page showing it goes on a computer where it is long. Nothing is written otherwise. */
const traceTo = gitTraceSet();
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
export const ROWS = namesIn(TABLE);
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
    ...environment(),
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
