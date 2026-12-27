/* The test sets of the TypeScript library (sets/*.yaml): each the files of a folder, with the packages beside them, and
   what the compiler run by hand, tsc --noEmit of the same version, says of it. RECORD_SETS=1 with the tests writes that
   anew, after a set or the version of the compiler changed. */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, realpath, stat, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { parse, parseDocument } from 'yaml';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import { tempFolder } from '../../../../../../test/unit/on-disk';
import type { CheckedFolder } from '../check';
import { work } from '../worker/worker';

const SETS = 'src/tools/libraries/library-typescript/0.0.1/tests/sets';

interface TestSet {
  /** the folder that is checked, by its path from the root of the set; the root where it is not said */
  readonly folder?: string;
  /** whether the declarations of React are installed with it */
  readonly react?: boolean;
  readonly missing?: readonly string[];
  readonly links?: Readonly<Record<string, string>>;
  readonly files: Readonly<Record<string, string>>;
  /** path(line,column): code: message */
  readonly faults: readonly string[];
}

/** The names of the sets. */
export async function names(): Promise<string[]> {
  return (await readdir(SETS)).map(name => name.replace(/\.yaml$/, '')).sort();
}
/** A set by its name. */
export async function setOf(name: string): Promise<TestSet> {
  return parse(await readFile(join(SETS, `${name}.yaml`), 'utf8')) as TestSet;
}
/** Writes files and links into a new folder, and answers it. */
export async function placed(
  files: Readonly<Record<string, string>>,
  links: Readonly<Record<string, string>> = {},
): Promise<string> {
  const root = await realpath(await tempFolder('typescript'));
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  for (const [path, to] of Object.entries(links)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await symlink(resolve(root, dirname(path), linked(path, to)), join(root, path));
  }
  return root;
}
/* a link into a package manager's own folder is said from there */
const linked = (path: string, to: string): string =>
  to.startsWith('.pnpm/') ? `${relative(dirname(path), 'node_modules')}/${to}` : to;

/** A set in a new folder, with React's declarations where it needs them; answers the folder that is checked. */
export async function laid(set: TestSet): Promise<string> {
  const folder = join(await placed(set.files, set.links), set.folder ?? '');
  if (set.react) {
    for (const name of ['@types/react', 'csstype']) {
      await cp(join('node_modules', name), join(folder, 'node_modules', name), { recursive: true });
    }
  }
  return folder;
}

/** What tsc --noEmit says of a folder, line by line. */
export async function byHand(folder: string): Promise<string[]> {
  const said = await new Promise<string>(done => {
    execFile(
      process.execPath,
      [resolve('node_modules/typescript-6/bin/tsc'), '--noEmit', '--pretty', 'false', '-p', folder],
      { cwd: folder },
      (_failed, out) => {
        done(out);
      },
    );
  });
  const lines: string[] = [];
  /* a path outside the folder is said whole, and the folder is another each time */
  const within = said.replace(/\/[^\s']*\/(?=node_modules\/)/g, '');
  for (const line of within.split(/\r?\n/)) {
    if (/^\s/.test(line)) {
      lines.push(`${lines.pop()} ${line.trim()}`);
    } else if (line) {
      lines.push(
        line.replace(/^(?:([^\s(][^(]*)(\(\d+,\d+\)): )?error /, (_all, path = '', at = '') => `${path}${at}: `),
      );
    }
  }
  return lines.sort();
}
/** Writes what was said into the file of a set. */
export async function record(name: string, faults: readonly string[]): Promise<void> {
  const file = join(SETS, `${name}.yaml`);
  const document = parseDocument(await readFile(file, 'utf8'));
  document.set('faults', document.createNode(faults));
  await writeFile(file, document.toString({ lineWidth: 0 }));
}

/** A folder on the disk as a check is handed it, with what it was asked to read. */
export function checkedAt(folder: string, item = folder): { checked: CheckedFolder; read: string[]; asked: unknown[] } {
  const read: string[] = [];
  const asked: unknown[] = [];
  const run: ToolWork['run'] = request => {
    asked.push(request);
    return work.run(structuredClone(request));
  };
  const under = async (path: string): Promise<string[]> => {
    const found: string[] = [];
    for (const one of await readdir(join(folder, path), { withFileTypes: true })) {
      const at = path ? `${path}/${one.name}` : one.name;
      if (one.isDirectory() && one.name !== 'node_modules') {
        found.push(...(await under(at)));
      } else if (one.isFile()) {
        found.push(at);
      }
    }
    return found;
  };
  const checked: CheckedFolder = {
    item,
    files: () => under(''),
    read: async path => {
      read.push(path);
      const at = join(folder, path);
      if (!existsSync(at)) {
        return undefined;
      }
      return (await stat(at)).isDirectory() ? 'folder' : readFile(at, 'utf8');
    },
    real: async path => {
      const at = join(folder, path);
      return existsSync(at)
        ? relative(folder, await realpath(at))
            .split(sep)
            .join('/')
        : undefined;
    },
    worker: { ask: async <R>(_tool: string, request: unknown) => (await run(request)) as R },
    signal: new AbortController().signal,
  };
  return { checked, read, asked };
}
