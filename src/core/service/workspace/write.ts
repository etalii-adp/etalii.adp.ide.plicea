/* Changing the files of a project (research R10): a command that changes more than one file is first worked out as
   steps, each of which is checked against the disk, and only then carried out, in a fixed order. What was there is
   kept in a journal in the data folder of the system before a step changes it. A step that fails takes back the steps
   before it; a journal that is found unfinished, because the program stopped midway, is taken back when the project is
   opened again. The journal of a command that was carried out is what Undo takes back (FR-019, FR-022).

   A file is written beside itself and renamed over what was there, so nobody reads half a file. */
import { ignored, log } from '../../log';
import { chmod, copyFile, cp, lstat, mkdir, readdir, rm, rmdir, stat } from 'node:fs/promises';
import { newShortGuid } from '../../storage/ids';
import { basename, dirname, join } from 'node:path';
import { inFolder, readBytes, readText, writeTo } from '../../files';
import { Refused } from '../../storage/backend';
import { besideOf } from './beside';
import { partsOf } from './paths';
import { renameSoon } from './rename';
import { versionOf } from './text';

/* One change to a project's files, with paths from its root folder and / between their folders. The steps of a
   command are carried out in this order, whatever order they are given in: folders made, files and folders renamed,
   files written, files and folders removed. A step that writes or removes names its path as it is after the renames. */
export type Step =
  /* a folder that is not there yet */
  | { do: 'folder'; path: string }
  /* a file, or a folder with all it holds, under another name or in another folder */
  | { do: 'rename'; from: string; to: string }
  /* a file with these bytes; base is the version the file has now, or null for a file that is not there yet */
  | { do: 'write'; path: string; bytes: Uint8Array; base: string | null }
  /* a file, or a folder with all it holds */
  | { do: 'remove'; path: string };

const ORDER = { folder: 0, rename: 1, write: 2, remove: 3 } as const;

/* a step as the journal keeps it: what it did, and the version it left: of the file a write wrote, and of a file that
   was renamed, which a rename leaves as it was. A folder that was renamed has none: what changes in it goes with it. */
type Kept =
  | { do: 'folder'; path: string }
  | { do: 'rename'; from: string; to: string; left?: string }
  | { do: 'write'; path: string; base: string | null; left: string }
  | { do: 'remove'; path: string };
interface Journal {
  label: string;
  /* the run of the program that wrote it, and its process, to tell a journal of a program that still runs from one
     that was left behind */
  run: string;
  pid: number;
  state: 'doing' | 'done';
  steps: Kept[];
}
/* a command that was carried out, as Undo and Redo need it */
export interface Done {
  label: string;
  steps: Step[];
  /* the folder of its journal */
  journal: string;
  /* every path it touched, as it was before and as it is after */
  touched: string[];
}

export const CONFLICT = 'conflict';
export const CHANGED = 'changed';
export const FAILED = 'failed';

/* this run of the program */
const RUN = newShortGuid();

/* thrown by a test in the place of the program stopping: nothing is taken back, and the journal stays */
export class Stopped extends Error {}

const exists = async (path: string): Promise<boolean> => !!(await lstat(path).catch(() => null));
const versionAt = async (path: string): Promise<string | null> => {
  try {
    return versionOf(await readBytes(path));
  } catch {
    return null;
  }
};
/* a file larger than this is told from another by its size and the moment it was written, which a rename keeps */
const HASHED = 32 * 1024 * 1024;
/* what a file is told from another version of itself by, and nothing for a folder or what is not there */
async function markOf(path: string): Promise<string | undefined> {
  const entry = await lstat(path).catch(() => null);
  if (!entry?.isFile()) {
    return undefined;
  }
  return entry.size > HASHED ? `${entry.size}@${entry.mtimeMs}` : ((await versionAt(path)) ?? undefined);
}
/* true where two names are one entry of a folder, as a name that differs only in its capitals is on some disks */
async function sameEntry(a: string, b: string): Promise<boolean> {
  const [one, other] = await Promise.all([lstat(a).catch(() => null), lstat(b).catch(() => null)]);
  return !!one && !!other && one.ino === other.ino && one.dev === other.dev && one.ino !== 0;
}
const parentOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
const under = (path: string, folder: string): boolean => path === folder || path.startsWith(folder + '/');

let writes = 0;
/* writes a file beside itself, with the rights the file had, and renames it over what was there */
export async function writeWhole(file: string, bytes: Uint8Array): Promise<void> {
  const beside = join(dirname(file), besideOf(basename(file), ++writes));
  const mode = (await stat(file).catch(() => null))?.mode;
  try {
    await writeTo(beside, bytes, { flag: 'wx' });
    if (mode !== undefined) {
      await chmod(beside, mode & 0o777);
    }
    await renameSoon(beside, file);
  } catch (error) {
    await rm(beside, { force: true });
    throw error;
  }
}
/* moves a file or a folder, also to another disk, where it is copied whole before the first is removed */
async function move(from: string, to: string): Promise<void> {
  try {
    await renameSoon(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') {
      throw error;
    }
    await cp(from, to + '.copying', { recursive: true, force: true, preserveTimestamps: true });
    await renameSoon(to + '.copying', to);
    await rm(from, { recursive: true, force: true });
  }
}

/* The changes the program makes to a project's files, written through journals so that a change is whole or not at
   all. */
export class Changes {
  private count = 0;

  constructor(
    /* the folder the journals of this project are kept in */
    private readonly journals: string,
    /* where a path from the project's root really is; refused where it leads out of the project */
    private readonly resolve: (path: string) => Promise<string>,
    /* called before each step with its number, by a test that makes one fail */
    private readonly fault?: (step: number) => void,
    /* the run of the program this is, where a test is another run than the one before it */
    private readonly run: string = RUN,
    /* throws for a path that is never written, whatever its folder is: one that is read through a link */
    private readonly refuse?: (path: string) => void,
    /* the folder an entry is in, where that is not what its folder's own path is: a path directly under a link is in
       the folder the link leads to, and the link has a folder of its own */
    private readonly holding: (path: string) => Promise<string> = path => resolve(parentOf(path)),
  ) {}

  /* where an entry of a folder is: the folder as it really is, and the entry itself, which is not followed where it is
     a link in the file system */
  private async entry(path: string): Promise<string> {
    if (!partsOf(path.replace('/./', '/')).length) {
      throw new Refused('invalid', 'The root folder of a project stays as it is.');
    }
    return join(await this.holding(path), basename(path));
  }

  /* Checks every step against the disk as it is, before anything is changed. Refused with `conflict` where a file is
     not the version the step was worked out from, and with `invalid` where a step cannot be carried out. */
  private async check(steps: readonly Step[]): Promise<void> {
    for (const step of steps) {
      for (const path of step.do === 'rename' ? [step.from, step.to] : [step.path]) {
        this.refuse?.(path);
      }
    }
    const made = new Set<string>();
    const renames = steps.filter(step => step.do === 'rename');
    /* a path as it was before the renames */
    const before = (path: string): string => {
      for (const { from, to } of renames) {
        if (under(path, to)) {
          return from + path.slice(to.length);
        }
      }
      return path;
    };
    const folderThere = async (path: string): Promise<boolean> => {
      if (made.has(path)) {
        return true;
      }
      return (await stat(await this.resolve(before(path))).catch(() => null))?.isDirectory() ?? false;
    };
    for (const step of steps) {
      if (step.do === 'folder') {
        if (await exists(await this.entry(step.path))) {
          throw new Refused('invalid', `${step.path} is there already.`);
        }
        if (!(await folderThere(parentOf(step.path)))) {
          throw new Refused('invalid', `${parentOf(step.path)} is not a folder.`);
        }
        made.add(step.path);
      } else if (step.do === 'rename') {
        /* a rename after another may name what that one moved, by where it is then (a project file in the folder of
           its project that was renamed) */
        const [from, to] = [await this.entry(before(step.from)), await this.entry(step.to)];
        if (!(await exists(from))) {
          throw new Refused('gone', `${step.from} is no longer there.`);
        }
        if ((await exists(to)) && !(await sameEntry(from, to))) {
          throw new Refused('taken', `${step.to} is there already.`);
        }
        if (!(await folderThere(parentOf(step.to)))) {
          throw new Refused('invalid', `${parentOf(step.to)} is not a folder.`);
        }
      } else if (step.do === 'write') {
        const was = before(step.path);
        const inMade = [...made].some(folder => under(step.path, folder));
        const version = inMade ? null : await versionAt(await this.resolve(was));
        if (step.base === null) {
          if (version !== null || (!inMade && (await exists(await this.entry(was))))) {
            throw new Refused('taken', `${step.path} is there already.`);
          }
          if (!(await folderThere(parentOf(step.path)))) {
            throw new Refused('invalid', `${parentOf(step.path)} is not a folder.`);
          }
        } else if (version !== step.base) {
          throw new Refused(
            CONFLICT,
            version === null ? `${was} is no longer there.` : `${was} changed since it was read.`,
          );
        }
      } else if (!(await exists(await this.entry(before(step.path))))) {
        throw new Refused('gone', `${step.path} is no longer there.`);
      }
    }
  }

  private async keep(folder: string, journal: Journal): Promise<void> {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeWhole(join(folder, 'journal.json'), Buffer.from(JSON.stringify(journal)));
  }

  private async carry(step: Step, kept: string): Promise<void> {
    if (step.do === 'folder') {
      await mkdir(await this.entry(step.path));
    } else if (step.do === 'rename') {
      await renameSoon(await this.entry(step.from), await this.entry(step.to));
    } else if (step.do === 'write') {
      const file = await this.resolve(step.path);
      if (step.base !== null) {
        await copyFile(file, kept);
      }
      await writeWhole(file, step.bytes);
    } else {
      await move(await this.entry(step.path), kept);
    }
  }

  /* Makes a step undone, whatever of it was done: the disk is looked at, and what the step left is put back as it was.
     Answers the path that is not as the step left it, where there is one; that path is left alone. */
  private async revert(step: Kept, kept: string): Promise<string | undefined> {
    if (step.do === 'folder') {
      const folder = await this.entry(step.path);
      if (!(await exists(folder))) {
        return undefined;
      }
      /* a folder that holds something nobody of this command put there stays */
      return rmdir(folder).then(
        () => undefined,
        () => step.path,
      );
    }
    if (step.do === 'rename') {
      const [from, to] = [await this.entry(step.from), await this.entry(step.to)];
      if (!(await exists(to))) {
        return (await exists(from)) ? undefined : step.to;
      }
      if ((await exists(from)) && !(await sameEntry(from, to))) {
        return step.from;
      }
      await renameSoon(to, from);
      return undefined;
    }
    if (step.do === 'write') {
      const file = await this.resolve(step.path);
      const version = await versionAt(file);
      if (version === step.base) {
        return undefined;
      }
      if (version !== step.left) {
        return step.path;
      }
      if (step.base === null) {
        await rm(file);
      } else {
        await writeWhole(file, await readBytes(kept));
      }
      return undefined;
    }
    if (!(await exists(kept))) {
      return undefined;
    }
    const path = await this.entry(step.path);
    /* what is there in its place was left when the removing stopped halfway, on another disk */
    if (await exists(path)) {
      await cp(kept, path, { recursive: true, force: true, preserveTimestamps: true });
    } else {
      await move(kept, path);
    }
    return undefined;
  }

  /* Carries out a command: every step is checked, the journal is written, and the steps are carried out. Where a step
     fails, the ones before it are taken back and the command is refused with `failed`; nothing is changed then. */
  async carryOut(label: string, given: readonly Step[]): Promise<Done> {
    const steps = [...given].sort((a, b) => ORDER[a.do] - ORDER[b.do]);
    await this.check(steps);
    const folder = join(this.journals, `${this.run}-${++this.count}`);
    const journal: Journal = {
      label,
      run: this.run,
      pid: process.pid,
      state: 'doing',
      steps: [],
    };
    for (const step of steps) {
      journal.steps.push(
        step.do === 'write'
          ? { do: 'write', path: step.path, base: step.base, left: versionOf(step.bytes) }
          : step.do === 'rename'
            ? { ...step, left: await markOf(await this.entry(step.from)) }
            : { ...step },
      );
    }
    await this.keep(folder, journal);
    let at = 0;
    try {
      for (; at < steps.length; at++) {
        this.fault?.(at);
        await this.carry(steps[at], join(folder, `kept-${at}`));
      }
    } catch (error) {
      if (error instanceof Stopped) {
        throw error;
      }
      for (let back = Math.min(at, steps.length - 1); back >= 0; back--) {
        await this.revert(journal.steps[back], join(folder, `kept-${back}`)).catch(ignored('workspace/write'));
      }
      await rm(folder, { recursive: true, force: true });
      const why = error instanceof Error ? error.message : String(error);
      throw new Refused(FAILED, `${label} could not be carried out, and nothing was changed. ${why}`);
    }
    await this.keep(folder, { ...journal, state: 'done' });
    return { label, steps, journal: folder, touched: touchedBy(steps) };
  }

  /* Takes back a command that was carried out (FR-022). Refused with `changed` and the file where a file it touched is
     no longer as the command left it; nothing is taken back then. */
  async takeBack(done: Done): Promise<void> {
    const journal = JSON.parse(await readText(inFolder(done.journal, 'journal.json'))) as Journal;
    for (const step of journal.steps) {
      const changed = await this.changedSince(step, journal.steps);
      if (changed) {
        throw new Refused(
          CHANGED,
          `${done.label} cannot be taken back: ${changed} changed since. Nothing was changed.`,
        );
      }
    }
    for (let back = journal.steps.length - 1; back >= 0; back--) {
      await this.revert(journal.steps[back], join(done.journal, `kept-${back}`));
    }
    await rm(done.journal, { recursive: true, force: true });
  }
  /* the path of a step that is not as the step left it, where there is one */
  private async changedSince(step: Kept, steps: readonly Kept[]): Promise<string | undefined> {
    if (step.do === 'folder') {
      return (await exists(await this.entry(step.path))) ? undefined : step.path;
    }
    if (step.do === 'rename') {
      const [from, to] = [await this.entry(step.from), await this.entry(step.to)];
      if (!(await exists(to))) {
        return step.to;
      }
      if ((await exists(from)) && !(await sameEntry(from, to))) {
        return step.from;
      }
      /* a file that was written since it was renamed, unless a later step of the command wrote it, which says so */
      const written = steps.some(other => other.do === 'write' && other.path === step.to);
      return step.left === undefined || written || (await markOf(to)) === step.left ? undefined : step.to;
    }
    if (step.do === 'write') {
      return (await versionAt(await this.resolve(step.path))) === step.left ? undefined : step.path;
    }
    return (await exists(await this.entry(step.path))) ? step.path : undefined;
  }
  /* Two commands that each wrote the same file and nothing else, the one right after the other, as one command: what
     is taken back is both, to the file as it was before the first. */
  async absorb(earlier: Done, later: Done): Promise<Done> {
    const [first, second] = [earlier.steps[0], later.steps[0]];
    if (first.do !== 'write' || second.do !== 'write' || first.path !== second.path) {
      return later;
    }
    const journal = JSON.parse(await readText(inFolder(later.journal, 'journal.json'))) as Journal;
    const kept = join(later.journal, 'kept-0');
    await rm(kept, { force: true });
    if (first.base !== null) {
      await copyFile(join(earlier.journal, 'kept-0'), kept);
    }
    journal.steps = journal.steps.map((step, at) => (at || step.do !== 'write' ? step : { ...step, base: first.base }));
    await this.keep(later.journal, journal);
    await rm(earlier.journal, { recursive: true, force: true });
    return { ...later, steps: [{ ...second, base: first.base }] };
  }
  /* forgets a command that was carried out: it can no longer be taken back, and what it kept is removed */
  async forget(done: Done): Promise<void> {
    await rm(done.journal, { recursive: true, force: true });
  }

  /* Looks for what an earlier run of the program left behind: a journal that is not finished is taken back, and one
     that is finished is of a session that is over. Answers the commands that were taken back, by what they are
     called. A journal of a program that still runs is left alone. */
  async recover(first?: () => Promise<unknown>): Promise<string[]> {
    const taken: string[] = [];
    for (const name of await readdir(this.journals).catch(() => [] as string[])) {
      const folder = join(this.journals, name);
      let journal: Journal | undefined;
      try {
        journal = JSON.parse(await readText(inFolder(folder, 'journal.json'))) as Journal;
      } catch (error) {
        /* a journal that was never written whole: no step of it was carried out */
        log.debug('workspace/write', 'An error was let go', error);
      }
      if (journal && (journal.run === this.run || (journal.pid !== process.pid && running(journal.pid)))) {
        continue;
      }
      if (journal?.state === 'doing') {
        if (!taken.length) {
          await first?.();
        }
        for (let back = journal.steps.length - 1; back >= 0; back--) {
          await this.revert(journal.steps[back], join(folder, `kept-${back}`)).catch(ignored('workspace/write'));
        }
        taken.push(journal.label);
      }
      await rm(folder, { recursive: true, force: true });
    }
    return taken;
  }
}

/* Writes the files of something new into a folder, each by its path from it with / between its folders. The folder is
   made where it is not there, and no file that is there is written over. Where one cannot be written, what was
   written and made is removed again, and it is refused with `failed`. */
export async function writeNew(folder: string, files: ReadonlyMap<string, string | Uint8Array>): Promise<void> {
  const back: Array<() => Promise<unknown>> = [];
  try {
    const first = await mkdir(folder, { recursive: true });
    if (first) {
      back.push(async () => {
        for (let at = folder; ; at = dirname(at)) {
          await rmdir(at);
          if (at === first || dirname(at) === at) {
            break;
          }
        }
      });
    }
    const made = new Set<string>();
    for (const [path, text] of files) {
      const parts = path.split('/');
      for (let depth = 1; depth < parts.length; depth++) {
        const within = join(folder, ...parts.slice(0, depth));
        if (made.has(within)) {
          continue;
        }
        made.add(within);
        await mkdir(within);
        back.push(() => rmdir(within));
      }
      const file = join(folder, ...parts);
      await writeTo(file, text, { flag: 'wx' });
      back.push(() => rm(file));
    }
  } catch (error) {
    for (const undo of back.reverse()) {
      await undo().catch(ignored('workspace/write'));
    }
    const why = error instanceof Error ? error.message : String(error);
    throw new Refused(FAILED, `It could not be written, and nothing was left behind. ${why}`);
  }
}

function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
/* every path the steps touch, as it was before and as it is after, for who reads the folders again */
export function touchedBy(steps: readonly Step[]): string[] {
  const paths = new Set<string>();
  for (const step of steps) {
    if (step.do === 'rename') {
      paths.add(step.from);
      paths.add(step.to);
    } else {
      paths.add(step.path);
    }
  }
  return [...paths];
}
