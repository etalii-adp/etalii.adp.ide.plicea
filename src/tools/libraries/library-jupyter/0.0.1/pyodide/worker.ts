/* The worker Python in the page runs in (etalii.adp spec 123, FR-042, research R5): Pyodide, with the wheels the build
   put beside it (assets.mjs), and the kernel that runs a cell's code (kernel.py). It is started by client/public.ts from
   the package's assets, and loads Pyodide from the folder beside it the first time it is asked to start. Before the
   first run the files of the notebook's folder are written into its file system, so that a cell that opens
   data/load.csv finds it; what the code wrote or changed there is answered when it is asked for. A page that is cross-
   origin isolated hands it a shared buffer, which Interrupt writes into; elsewhere Interrupt ends the worker. */
import { loadPyodide, type PyodideAPI } from 'pyodide';
// @ts-expect-error -- esbuild hands a file imported as text over as a string, which TypeScript has no type for
import KERNEL from './kernel.py' with { type: 'text' };

/* what the page asks */
export type WorkerAsked =
  | {
      readonly do: 'start';
      readonly folder: string;
      readonly files: Readonly<Record<string, string>>;
      readonly interrupt?: SharedArrayBuffer;
    }
  | { readonly do: 'run'; readonly id: number; readonly code: string }
  | { readonly do: 'written'; readonly id: number };
/* what it answers */
export type WorkerSaid =
  | { readonly started: true }
  | { readonly failed: string }
  | { readonly id: number; readonly out: string }
  | { readonly id: number; readonly ran: string }
  | { readonly id: number; readonly written: Readonly<Record<string, string>> };

/* where the notebook's folder is in the worker's file system */
const HOME = '/home/pyodide/project';

interface Scope {
  onmessage: ((event: MessageEvent<WorkerAsked>) => void) | null;
  postMessage: (said: WorkerSaid) => void;
}
const scope = globalThis as Scope;
/* what is used of Pyodide's file system, which is Emscripten's and has no types of its own */
interface PythonFiles {
  mkdirTree: (path: string) => void;
  writeFile: (path: string, text: string, how: { readonly encoding: 'utf8' }) => void;
  readdir: (path: string) => string[];
  stat: (path: string) => { readonly mode: number };
  isDir: (mode: number) => boolean;
  readFile: (path: string) => Uint8Array;
}
const filesOf = (loaded: PyodideAPI): PythonFiles => loaded.FS as PythonFiles;
/* a function of the kernel (kernel.py), by its name */
const kernelOf = (loaded: PyodideAPI, name: string): unknown =>
  (loaded.globals as PyodideAPI['globals'] & { get: (name: string) => unknown }).get(name);

let python: PyodideAPI | undefined;
let folder = HOME;
let given: Readonly<Record<string, string>> = {};
/* runs one after another, as a kernel does */
let queue: Promise<unknown> = Promise.resolve();

const pathIn = (base: string, path: string): string => `${base}/${path}`.replace(/\/+/g, '/');

async function start(asked: Extract<WorkerAsked, { do: 'start' }>): Promise<void> {
  const base = new URL('./pyodide/', import.meta.url).href;
  const loaded = await loadPyodide({ indexURL: base, packageBaseUrl: base });
  if (asked.interrupt) {
    loaded.setInterruptBuffer(new Int32Array(asked.interrupt));
  }
  folder = pathIn(HOME, asked.folder);
  const files = filesOf(loaded);
  given = asked.files;
  for (const [path, text] of Object.entries(asked.files)) {
    const file = pathIn(folder, path);
    files.mkdirTree(file.slice(0, file.lastIndexOf('/')) || '/');
    files.writeFile(file, text, { encoding: 'utf8' });
  }
  loaded.runPython(KERNEL as string);
  (kernelOf(loaded, 'start') as (folder: string) => void)(folder);
  python = loaded;
}

async function run(id: number, code: string): Promise<void> {
  const loaded = python;
  if (!loaded) {
    throw new Error('Python in the page was not started');
  }
  const emit = (content: string): void => {
    scope.postMessage({ id, out: content });
  };
  try {
    /* the packages the build holds that the code imports, loaded the first time one is */
    await loaded.loadPackagesFromImports(code, { messageCallback: () => undefined, errorCallback: () => undefined });
    /* oxlint-disable-next-line plicea/no-silent-catch -- this worker holds the kernel alone and imports nothing of Plicea, its records included */
  } catch {
    /* a package the build does not hold: the import itself says so */
  }
  const start = kernelOf(loaded, 'run') as (code: string, emit: (content: string) => void) => Promise<string>;
  const ran = start(code, emit);
  scope.postMessage({ id, ran: await ran });
}

/* the files under the notebook's folder that are not as they were handed in: changed or new, as text */
function written(): Record<string, string> {
  const loaded = python;
  const found: Record<string, string> = {};
  if (!loaded) {
    return found;
  }
  const files = filesOf(loaded);
  const walk = (at: string, from: string): void => {
    for (const name of files.readdir(at)) {
      if (name === '.' || name === '..' || name === '__pycache__') {
        continue;
      }
      const path = `${at}/${name}`;
      const relative = from ? `${from}/${name}` : name;
      const kind = files.stat(path);
      if (files.isDir(kind.mode)) {
        walk(path, relative);
        continue;
      }
      let text: string;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(files.readFile(path));
      } catch {
        continue;
      }
      if (given[relative] !== text) {
        found[relative] = text;
      }
    }
  };
  walk(folder, '');
  return found;
}

scope.onmessage = ({ data: asked }) => {
  queue = queue.then(async () => {
    try {
      if (asked.do === 'start') {
        await start(asked);
        scope.postMessage({ started: true });
      } else if (asked.do === 'run') {
        await run(asked.id, asked.code);
      } else {
        scope.postMessage({ id: asked.id, written: written() });
      }
    } catch (error) {
      const said = error instanceof Error ? error.message : String(error);
      if (asked.do === 'run') {
        /* what failed around the code, as an error of the cell */
        scope.postMessage({
          id: asked.id,
          out: JSON.stringify({ type: 'error', ename: 'Error', evalue: said, traceback: [said] }),
        });
        scope.postMessage({ id: asked.id, ran: JSON.stringify({ status: 'error', count: null }) });
      } else if (asked.do === 'written') {
        scope.postMessage({ id: asked.id, written: {} });
      } else {
        scope.postMessage({ failed: said });
      }
    }
  });
};
