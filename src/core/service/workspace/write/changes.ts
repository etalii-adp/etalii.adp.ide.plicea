/* The changes a page asks for, written as one: all of them, or none. */
import {
  CHANGED,
  CONFLICT,
  type Done,
  FAILED,
  type Journal,
  type Kept,
  ORDER,
  RUN,
  type Step,
  Stopped,
  exists,
  markOf,
  move,
  parentOf,
  running,
  sameEntry,
  under,
  versionAt,
  writeWhole,
} from '../write';
import { partsOf } from '../paths';
import { Refused } from '../../../storage/backend';
import { basename, join } from 'node:path';
import { copyFile, cp, mkdir, readdir, rm, rmdir, stat } from 'node:fs/promises';
import { renameSoon } from '../rename';
import { inFolder, readBytes, readText } from '../../../files';
import { versionOf } from '../text';
import { ignored, log } from '../../../log';
import { nth } from '../../../platform/present';

/* The changes the program makes to a project's files, written through journals so that a change is whole or not at
   all. */
export class Changes {
  private count = 0;

  /* the folder the journals of this project are kept in */
  private readonly journals: string;
  /* where a path from the project's root really is; refused where it leads out of the project */
  private readonly resolve: (path: string) => Promise<string>;
  /* called before each step with its number, by a test that makes one fail */
  private readonly fault?: ((step: number) => void) | undefined;
  /* the run of the program this is, where a test is another run than the one before it */
  private readonly run: string;
  /* throws for a path that is never written, whatever its folder is: one that is read through a link */
  private readonly refuse?: ((path: string) => void) | undefined;
  /* the folder an entry is in, where that is not what its folder's own path is: a path directly under a link is in
     the folder the link leads to, and the link has a folder of its own */
  private readonly holding: (path: string) => Promise<string>;

  constructor(
    journals: string,
    resolve: (path: string) => Promise<string>,
    fault?: (step: number) => void,
    run: string = RUN,
    refuse?: (path: string) => void,
    holding: (path: string) => Promise<string> = path => resolve(parentOf(path)),
  ) {
    this.journals = journals;
    this.resolve = resolve;
    this.fault = fault;
    this.run = run;
    this.refuse = refuse;
    this.holding = holding;
  }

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
        await this.carry(nth(steps, at), join(folder, `kept-${at}`));
      }
    } catch (error) {
      if (error instanceof Stopped) {
        throw error;
      }
      for (let back = Math.min(at, steps.length - 1); back >= 0; back--) {
        await this.revert(nth(journal.steps, back), join(folder, `kept-${back}`)).catch(ignored('workspace/write'));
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
      await this.revert(nth(journal.steps, back), join(done.journal, `kept-${back}`));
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
    if (first?.do !== 'write' || second?.do !== 'write' || first.path !== second.path) {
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
          await this.revert(nth(journal.steps, back), join(folder, `kept-${back}`)).catch(ignored('workspace/write'));
        }
        taken.push(journal.label);
      }
      await rm(folder, { recursive: true, force: true });
    }
    return taken;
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
