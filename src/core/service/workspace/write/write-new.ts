/* Writes a file that is not there yet. */
import { mkdir, rm, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writeTo } from '../../../files';
import { ignored } from '../../../log';
import { Refused } from '../../../storage/backend';
import { FAILED } from '../write';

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
