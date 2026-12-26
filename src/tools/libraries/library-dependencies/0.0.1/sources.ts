/* The files a program is read from: those of the whole program an item is a part of, so that what it takes from the rest
   of it is known, from the folder down that says what the program is, as the topmost with a package.json. */
import type { Analysis } from './analysis';
import { analysisBy } from './choices';
import type { Words } from './follow/run';
import type { ProgramSeen } from './program';

/* what is needed of the files of a computer (ide-io's files) */
interface Files {
  readonly list: (
    path: string,
  ) => Promise<ReadonlyArray<{ readonly name: string; readonly folder: boolean; readonly size: number }>>;
  readonly read: (path: string) => Promise<Uint8Array>;
}
export interface SourceFile {
  /* from the topmost folder, with / between its folders */
  readonly path: string;
  readonly text: string;
}
export interface Sources {
  /* where the paths are from */
  readonly top: string;
  readonly files: readonly SourceFile[];
  /* the item, as the start of the paths under it: empty for the whole program, and else a folder or a file */
  readonly item: string;
  /* the item is a file */
  readonly single: boolean;
  /* there are more than were read */
  readonly more: boolean;
}
export interface Looked {
  /* the files that say what a program is, as package.json: they are read too */
  readonly manifests: readonly string[];
  /* what the names of the sources end with */
  readonly endings: readonly string[];
  /* folders with nothing of the program itself */
  readonly skip: readonly string[];
}

const MOST_FILES = 4000;
const MOST_BYTES = 1_000_000;
const ALWAYS = ['node_modules', 'dist', 'build', 'out', 'target', 'coverage', '__pycache__', 'venv'];

const slashed = (path: string): string => path.replaceAll('\\', '/').replace(/(?<=[^/])\/$/, '');
const upOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

/** The files of the program an item is of. */
export async function sourcesOf(
  files: Files,
  where: { readonly root: string; readonly file: string },
  looked: Looked,
): Promise<Sources> {
  const root = slashed(where.root);
  const said = slashed(where.file);
  const isFile = await files.list(said).then(
    () => false,
    () => true,
  );
  /* what says what a program is stands for all of it, and the .adp of a folder for that folder */
  const whole = isFile && ['.adp', ...looked.manifests].includes(said.slice(said.lastIndexOf('/') + 1));
  const item = whole ? upOf(said) : said;
  const single = isFile && !whole;
  let top = single ? upOf(item) : item;
  for (let at = top; at === root || at.startsWith(`${root}/`); at = upOf(at)) {
    const held = await files.list(at).catch(() => []);
    if (held.some(one => !one.folder && looked.manifests.includes(one.name))) {
      top = at;
    }
    if (at === root) {
      break;
    }
  }
  const skip = new Set([...ALWAYS, ...looked.skip]);
  const found: SourceFile[] = [];
  let more = false;
  const waiting = [''];
  for (let folder = waiting.shift(); folder !== undefined; folder = waiting.shift()) {
    const held = await files.list(folder ? `${top}/${folder}` : top).catch(() => []);
    for (const one of [...held].sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const path = folder ? `${folder}/${one.name}` : one.name;
      if (one.folder) {
        if (!skip.has(one.name) && !one.name.startsWith('.')) {
          waiting.push(path);
        }
      } else if (looked.manifests.includes(one.name) || looked.endings.some(ending => one.name.endsWith(ending))) {
        if (found.length >= MOST_FILES || one.size > MOST_BYTES) {
          more = true;
        } else {
          found.push({ path, text: new TextDecoder().decode(await files.read(`${top}/${path}`)) });
        }
      }
    }
  }
  return { top, files: found, item: item === top ? '' : item.slice(top.length + 1), single, more };
}
/** Whether a file is of the item. */
export const isOf = (sources: Sources, path: string): boolean =>
  sources.item === '' || path === sources.item || path.startsWith(`${sources.item}/`);

/** What is read of the program of an item: from where the item begins, or, where it is a part of a program that begins
    elsewhere, from its own types. */
export function analysisOfItem(sources: Sources, seen: ProgramSeen, words: Words): Analysis {
  const fileOf = new Map(seen.modules.map(one => [one.id, one.file]));
  const own = seen.starts.filter(one => isOf(sources, fileOf.get(one.module) ?? ''));
  const notes = sources.more
    ? [...seen.notes, { message: 'The program has more source than is read here, so a part of it is missing' }]
    : seen.notes;
  if (own.length) {
    const read = analysisBy({ ...seen, starts: own, notes }, words);
    if (read.registrations.length || sources.item === '') {
      return read.registrations.length ? read : analysisBy({ ...seen, starts: own, notes }, words, () => true);
    }
  }
  return analysisBy({ ...seen, notes }, words, file => isOf(sources, file));
}
