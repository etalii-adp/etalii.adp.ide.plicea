/* Where a run of the tests keeps what it makes for a moment: a folder of its own under the system's folder for what is
   passing, which is deleted when the run ends. The tests make thousands of clones, programs and projects there, each in
   a folder of its own, and none of them deleted it, so the system's folder filled up: ten thousand folders on a
   computer, and a whole disk in a cloud session. Importing this points TMPDIR, TEMP and TMP, which os.tmpdir() reads,
   at the run's folder, for this process and for every process it starts, the program and git included. A process
   that was started by a run that has its folder already keeps that one, so the run that made it deletes it.

   A folder that a run left because it was killed outright is deleted by a later run once it is a day old. */
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PREFIX = 'adp-test-run-';
const DAY_MS = 24 * 60 * 60 * 1000;

const remove = folder => {
  try {
    /* on Windows a git that is still ending can hold a file a moment longer */
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (e) {
    console.warn(`The folder of the run of the tests, ${folder}, could not be deleted: ${e.message}`);
  }
};

if (!process.env.PLICEA_TEST_TEMP) {
  const system = tmpdir();
  for (const name of readdirSync(system)) {
    if (!name.startsWith(PREFIX)) {
      continue;
    }
    const folder = join(system, name);
    try {
      if (Date.now() - statSync(folder).mtimeMs > DAY_MS) {
        remove(folder);
      }
    } catch {
      /* deleted by another run in the meantime */
    }
  }
  const folder = mkdtempSync(join(system, PREFIX));
  Object.assign(process.env, { PLICEA_TEST_TEMP: folder, TMPDIR: folder, TEMP: folder, TMP: folder });
  process.on('exit', () => {
    remove(folder);
  });
  /* stopped with Ctrl+C or by a runner: deleted as well, and stopped as it would have been */
  for (const [signal, code] of [
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ]) {
    process.once(signal, () => process.exit(code));
  }
}
