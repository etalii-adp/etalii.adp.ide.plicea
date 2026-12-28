/* The worker's start on the examples (etalii.adp spec 109, contracts/backends.md): the example archive the build
   wrote is fetched from the pages' own site and written into the worker's file system, which then holds the examples'
   repository with its remote beside it. A file system that holds the repository already, as the browser's database
   does at a later visit, is left as it is, with what was done in it. */
import { unpack } from '../../service/examples-archive';
import type { RunnerFs } from '../../git/browser';
import { requested } from '../../network';

/** Writes the examples into `fs` unless `dir` is their repository already; answers whether it wrote them. */
export async function examplesStart(fs: RunnerFs, dir: string, archive: () => Promise<Uint8Array>): Promise<boolean> {
  const there = await fs.promises.stat(`${dir}/.git`).then(
    found => found.isDirectory(),
    () => false,
  );
  if (there) {
    return false;
  }
  const bytes = await archive();
  /* over a thousand files: kept in the browser's database at once, where the file system can */
  const gathered = (fs.promises as { gathered?: <T>(run: () => Promise<T>) => Promise<T> }).gathered;
  await (gathered ? gathered(() => unpack(bytes, fs)) : unpack(bytes, fs));
  return true;
}

/** The archive at an address, as the worker fetches it. */
export async function fetched(address: string): Promise<Uint8Array> {
  const answer = await requested(address);
  if (!answer.ok) {
    throw new Error(`The examples cannot be fetched: ${address} answers ${answer.status}.`);
  }
  return new Uint8Array(await answer.arrayBuffer());
}
