/* The size of a folder, counted when the administrator asks for it and not before (spec 101, FR-032 and FR-033;
   research R12): what every file in it takes on disk, and how many files there are. A link is not followed, and a file
   that has two names counts once. The walk runs in turns, so that the program goes on answering, says how far it is
   twice a second, and can be stopped. A size is kept here by the id of what was counted until the program stops, and
   is written to no file: it is no change of the data folder. */
import { join } from 'node:path';
import { present } from '../../../platform/present';
import { lstat, lstatIfThere, opendir } from '../../../files';
import { ignored } from '../../../log';

export interface Size {
  /* counting: on its way, with what is counted so far; done; stopped: on request, with what was counted until then;
     gone: its folder is not there, or went while it was counted */
  readonly state: 'counting' | 'done' | 'stopped' | 'gone';
  readonly bytes: number;
  readonly files: number;
  /* when it ended, as ISO 8601; empty while it is counted */
  readonly at: string;
}
export interface SizesOptions {
  /* told how far a count is, and how it ended */
  told?: (id: string, size: Size) => void;
  now?: () => Date;
  /* how many entries are looked at before the program does its other work, and how often it is told how far it is */
  turn?: number;
  everyMs?: number;
}
interface Count {
  size: Size;
  stopped: boolean;
  ended: Promise<Size>;
}

const isGone = (error: unknown): boolean =>
  ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException | null)?.code ?? '');
/* the program's other work gets its turn */
const otherWork = (): Promise<void> => new Promise(done => setImmediate(done));

/* How large each project is, counted now and then and told to who asks. */
export class Sizes {
  private readonly counts = new Map<string, Count>();
  private readonly told: (id: string, size: Size) => void;
  private readonly now: () => Date;
  private readonly turn: number;
  private readonly everyMs: number;

  constructor(options: SizesOptions = {}) {
    this.told = options.told ?? (() => undefined);
    this.now = options.now ?? (() => new Date());
    this.turn = options.turn ?? 256;
    this.everyMs = options.everyMs ?? 500;
  }

  /* Counts a folder under an id, from nothing; a count of that id that is on its way is stopped for it. Answers at
     once, with nothing counted yet. */
  start(id: string, folder: string): Size {
    const before = this.counts.get(id);
    if (before) {
      before.stopped = true;
    }
    const count: Count = {
      size: { state: 'counting', bytes: 0, files: 0, at: '' },
      stopped: false,
      ended: Promise.resolve(undefined as never),
    };
    this.counts.set(id, count);
    count.ended = this.walk(id, folder, count);
    return count.size;
  }
  /* stops a count that is on its way; what was counted until then stays in view, as stopped */
  stop(id: string): void {
    const count = this.counts.get(id);
    if (count?.size.state === 'counting') {
      count.stopped = true;
    }
  }
  /* what was counted is no longer in view, as where its folder was deleted; a count on its way ends */
  forget(id: string): void {
    const count = this.counts.get(id);
    if (!count) {
      return;
    }
    count.stopped = true;
    this.counts.delete(id);
  }
  of(id: string): Size | undefined {
    return this.counts.get(id)?.size;
  }
  all(): Map<string, Size> {
    return new Map([...this.counts].map(([id, count]) => [id, count.size]));
  }
  /* how the count of an id ended, once it has: for who waits for it */
  async ended(id: string): Promise<Size> {
    const count = this.counts.get(id);
    if (!count) {
      throw new Error(`Nothing is counted as ${id}.`);
    }
    return count.ended;
  }

  private async walk(id: string, root: string, count: Count): Promise<Size> {
    let [bytes, files, looked] = [0, 0, 0];
    let last = performance.now();
    /* a file that has more names than one, by where the system keeps it: counted under the first */
    const twice = new Set<string>();
    const end = (state: Size['state']): Size => {
      count.size = { state, bytes, files, at: this.now().toISOString() };
      /* a count that was replaced or forgotten tells nobody how it ended */
      if (this.counts.get(id) === count) {
        this.told(id, count.size);
      }
      return count.size;
    };
    /* a turn for the program's other work first: whoever asked is answered before anything is counted */
    await otherWork();
    const folders = [root];
    while (folders.length) {
      const folder = present(folders.pop(), 'folders.pop()');
      let entries;
      try {
        entries = await opendir(folder);
      } catch (error) {
        if (folder === root && isGone(error)) {
          return end('gone');
        }
        /* a folder that went meanwhile, or that the program may not read, holds nothing that is counted */
        continue;
      }
      try {
        for await (const entry of entries) {
          if (count.stopped) {
            return end('stopped');
          }
          const path = join(folder, entry.name);
          if (entry.isDirectory()) {
            folders.push(path);
          } else {
            /* a link is looked at itself, and not what it leads to */
            const about = await lstat(path, { bigint: true }).catch(ignored('workspace/sizes'));
            if (about) {
              const key = about.nlink > 1n ? `${about.dev}:${about.ino}` : '';
              if (!key || !twice.has(key)) {
                if (key) {
                  twice.add(key);
                }
                bytes += about.blocks ? Number(about.blocks) * 512 : Number(about.size);
                files++;
              }
            }
          }
          if (++looked % this.turn === 0) {
            await otherWork();
            if (performance.now() - last >= this.everyMs) {
              last = performance.now();
              count.size = { state: 'counting', bytes, files, at: '' };
              if (this.counts.get(id) === count) {
                this.told(id, count.size);
              }
            }
          }
        }
      } catch (error) {
        /* the folder went while it was read */
        if (!isGone(error)) {
          throw error;
        }
      }
    }
    if (count.stopped) {
      return end('stopped');
    }
    /* a folder that is gone by now was not counted whole */
    return (await lstatIfThere(root)) ? end('done') : end('gone');
  }
}
