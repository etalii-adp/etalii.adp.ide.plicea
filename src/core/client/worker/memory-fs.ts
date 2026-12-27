/* The worker's file system kept in memory (etalii.adp spec 109, research R6): the same lightning-fs as fs.ts makes on
   the browser's database, on lightning-fs's own backend that keeps everything in the worker's memory. It is what a
   backend that forgets at every start works on (`memory`, `empty`, a guest's view), and what the build and the tests
   make the examples' file system on, in Node as in a worker. */
import LightningFS from '@isomorphic-git/lightning-fs';
import { browserFs, type BrowserFs, type Working, type Written } from './fs';

const MemoryBackend = (LightningFS as typeof LightningFS & { MemoryBackend: new () => unknown }).MemoryBackend;

let made = 0;
/** A file system of its own in memory, telling `written` of every change. */
export function memoryFs(written?: Written, working?: Working): BrowserFs {
  return browserFs(`memory-${made++}`, { written, db: new MemoryBackend(), working });
}
