/* The TypeScript of an item as one program: the module each import leads to, by its path, by the packages of a workspace
   and by the paths of a tsconfig.json, and where the program begins. */
import type {
  Module,
  ProgramSeen,
  Sources,
  Start,
  Step,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { Reader } from './modules';
import { leading } from '../../../../../core/platform/present';

/* the files that say what a program is, and those with source */
export const LOOKED = {
  manifests: ['package.json', 'tsconfig.json', 'tsconfig.base.json'],
  endings: ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.jsx'],
  skip: ['test', 'tests', '__tests__', 'e2e', 'fixtures', 'public', 'vendor'],
};
const LEFT_OUT = /(\.d\.[cm]?ts|\.(test|spec|stories|config)\.[cm]?[jt]sx?|\.min\.js)$/;
const ENDINGS = ['', '.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.jsx', '/index.ts', '/index.tsx', '/index.js'];

/* a path without the steps in it that lead up */
function normal(path: string): string {
  const parts: string[] = [];
  for (const one of path.split('/')) {
    if (one === '..') {
      parts.pop();
    } else if (one !== '.' && one !== '') {
      parts.push(one);
    }
  }
  return parts.join('/');
}
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));
/* a name for what is in a file: its path in words with a point between the folders */
export const idOf = (path: string): string =>
  path
    .replace(/\.[cm]?[jt]sx?$/, '')
    .replace(/[^\w/]/g, '_')
    .replaceAll('/', '.');

interface Package {
  readonly folder: string;
  readonly name: string;
  readonly entry: string;
}
interface Paths {
  readonly folder: string;
  readonly paths: Readonly<Record<string, readonly string[]>>;
}
/* a file of settings may have comments and commas that JSON has not */
function settings(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(
      text.replace(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|,(?=\s*[\]}])/g, one =>
        one.startsWith('"') ? one : '',
      ),
    );
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
/* the file a package begins with, of what its package.json says: exports, main or its index */
function entryOf(own: Record<string, unknown>): string {
  let exported = own.exports;
  for (let deep = 0; deep < 4 && typeof exported === 'object' && exported !== null; deep++) {
    const held = exported as Record<string, unknown>;
    exported = held['.'] ?? held.types ?? held.import ?? held.default ?? held.node;
  }
  for (const one of [exported, own.types, own.main]) {
    if (typeof one === 'string') {
      return one;
    }
  }
  return 'index';
}

class Leads {
  private readonly files: ReadonlySet<string>;
  private readonly packages: Package[] = [];
  private readonly paths: Paths[] = [];
  constructor(sources: Sources) {
    this.files = new Set(sources.files.map(one => one.path));
    for (const { path, text } of sources.files) {
      const folder = folderOf(path);
      if (path.endsWith('package.json')) {
        const own = settings(text);
        if (typeof own.name === 'string') {
          this.packages.push({ folder, name: own.name, entry: entryOf(own) });
        }
      } else if (path.endsWith('.json')) {
        const { baseUrl, paths } = (settings(text).compilerOptions ?? {}) as {
          baseUrl?: string;
          paths?: Paths['paths'];
        };
        const from = normal(`${folder}/${baseUrl ?? '.'}`);
        this.paths.push({ folder: from, paths: { ...(paths ?? {}), ...(baseUrl ? { '*': ['*'] } : {}) } });
      }
    }
  }
  /* the file a path without its ending is; one that is built is that of its source */
  private file(path: string): string | undefined {
    const bare = normal(path);
    const source = bare.replace(/(^|\/)(dist|lib|build|out)\//, '$1src/');
    for (const one of new Set([
      bare,
      bare.replace(/(\.d)?\.[cm]?[jt]s$/, ''),
      source.replace(/(\.d)?\.[cm]?[jt]s$/, ''),
    ])) {
      const found = ENDINGS.map(ending => one + ending).find(each => this.files.has(each));
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }
  from(file: string, to: string): string | undefined {
    if (to.startsWith('.')) {
      return this.file(`${folderOf(file)}/${to}`);
    }
    for (const { folder, paths } of this.paths) {
      if (folder !== '' && !file.startsWith(`${folder}/`)) {
        continue;
      }
      for (const [pattern, leads] of Object.entries(paths)) {
        const [before, after] = leading(pattern.split('*'), 1);
        const fits = after === undefined ? to === pattern : to.startsWith(before) && to.endsWith(after);
        if (fits) {
          const rest = after === undefined ? '' : to.slice(before.length, to.length - after.length);
          const found = leads.map(one => this.file(`${folder}/${one.replace('*', rest)}`)).find(Boolean);
          if (found !== undefined) {
            return found;
          }
        }
      }
    }
    const own = this.packages.find(one => to === one.name || to.startsWith(`${one.name}/`));
    if (!own) {
      return undefined;
    }
    const rest = to.slice(own.name.length + 1);
    return this.file(`${own.folder}/${rest || own.entry}`) ?? this.file(`${own.folder}/src/${rest || 'index'}`);
  }
}

/* whether a module does something when it is run, and not only says what it has */
const begins = (body: readonly Step[]): boolean =>
  body.some(
    one => (one.is === 'do' && one.of.is !== 'text') || one.is === 'loop' || one.is === 'try' || one.is === 'set',
  );

/** The program an item is a part of. */
export function programOf(sources: Sources): ProgramSeen {
  const leads = new Leads(sources);
  const modules: Module[] = [];
  const notes: Array<ProgramSeen['notes'][number]> = [];
  const read = sources.files.filter(one => !one.path.endsWith('.json') && !LEFT_OUT.test(one.path));
  for (const { path, text } of read) {
    const lead = (to: string): string | undefined => {
      const found = leads.from(path, to);
      return found === undefined ? undefined : idOf(found);
    };
    try {
      modules.push(new Reader(idOf(path), path, text, lead).read());
    } catch (error) {
      notes.push({
        message: `It could not be read: ${error instanceof Error ? error.message : String(error)}`,
        file: path,
      });
    }
  }
  const used = new Set(
    modules.flatMap(one => [...one.imports.flatMap(each => (each.typed ? [] : each.module)), ...(one.all ?? [])]),
  );
  const starts = modules.filter(one => !used.has(one.id) && begins(one.body));
  return {
    modules,
    starts: starts.map((one): Start => ({ module: one.id, label: labelOf(one.file) })),
    notes,
    files: read.length,
  };
}
/* a program by the folder it is in, or by its file: outage-service of packages/outage-service/src/main.ts */
function labelOf(file: string): string {
  const parts = file.replace(/\.[cm]?[jt]sx?$/, '').split('/');
  const name = parts.pop() ?? file;
  const folder = parts.filter(one => one !== 'src').at(-1);
  return ['main', 'index', 'server', 'app'].includes(name) && folder ? folder : name;
}
