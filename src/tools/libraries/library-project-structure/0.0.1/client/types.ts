/* What a page knows of the types at and below the folder of a canvas: read from the source files there by the language's
   own reader (language.ts), the way a class view lists them before anything is built. The files are those the hierarchy holds as items and every
   other file with an ending of the language the program finds there, but what a build makes. They are read a few at a time and each
   again when it changed, and what is known is told to what shows it. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { isSourcePath, type StructureLanguage } from '../language';
import type { SourceDeclaration } from '../source';

/* how many files are asked for at once */
const AT_ONCE = 12;

/** A type, with the file that declares it, by its path from the folder of the canvas. */
export interface FoundDeclaration extends SourceDeclaration {
  readonly file: string;
}
/** What is known of the types of a folder: all of them, and whether files are still on their way. */
export interface FoundTypes {
  readonly types: readonly FoundDeclaration[];
  /* the type of a name: that of the file it is said to be in, or else the only one of that name, which moved */
  readonly of: (type: string, file: string) => FoundDeclaration | undefined;
  readonly coming: boolean;
}

interface Folder {
  /* the files the program found, and the state of the hierarchy it was asked in */
  listed: readonly string[];
  asked: string;
  /* each file as it was last read */
  readonly read: Map<string, { text: string; types: readonly FoundDeclaration[] }>;
  found: FoundTypes;
}
const folders = new WeakMap<ToolHost, Map<string, Folder>>();
const NONE: FoundTypes = { types: [], of: () => undefined, coming: true };
/* the types with the ways to find one: several files may each declare one of the same name */
function foundOf(types: readonly FoundDeclaration[], coming: boolean): FoundTypes {
  const named = new Map<string, FoundDeclaration[]>();
  for (const type of types) {
    const others = named.get(type.fullName);
    if (others) {
      others.push(type);
    } else {
      named.set(type.fullName, [type]);
    }
  }
  return {
    types,
    of: (name, file) => {
      const all = named.get(name) ?? [];
      return all.find(type => type.file === file) ?? (all.length === 1 ? all[0] : undefined);
    },
    coming,
  };
}

function folderOf(host: ToolHost, canvas: Item): Folder {
  let kept = folders.get(host);
  if (!kept) {
    kept = new Map();
    folders.set(host, kept);
  }
  let folder = kept.get(canvas.id);
  if (!folder) {
    kept.set(canvas.id, (folder = { listed: [], asked: '', read: new Map(), found: NONE }));
  }
  return folder;
}
const isUnder = (one: Item, level: Item): boolean => {
  for (let at = one.parent; at; at = at.parent) {
    if (at.id === level.id) {
      return true;
    }
  }
  return false;
};

/** The types of the folder of a canvas as they are known. */
export const typesOf = (host: ToolHost, canvas: Item): FoundTypes => folderOf(host, canvas).found;

/* Reads what can be read now; answers whether what is known changed. */
export function readTypes(language: StructureLanguage, host: ToolHost, canvas: Item, tell: () => void): boolean {
  const folder = folderOf(host, canvas);
  const level = canvas.parent;
  if (!level) {
    return false;
  }
  const items = host.hierarchy
    .everyItem()
    .filter(one => language.files.kinds.includes(one.kind) && isUnder(one, level))
    .map(one => host.hierarchy.addressOf(canvas, one));
  /* the files that are no items are listed again whenever the hierarchy has others than it had */
  const now = `${host.hierarchy.everyItem().length} ${items.join('|')}`;
  if (folder.asked !== now) {
    folder.asked = now;
    Promise.all(language.files.endings.map(ending => host.hierarchy.filesEnding(canvas, ending))).then(
      files => {
        folder.listed = files.flat();
        tell();
      },
      /* a page that lists no files has those of the hierarchy */
      () => undefined,
    );
  }
  const files = [...new Set([...items, ...folder.listed])]
    .filter(path => isSourcePath(language, path))
    .sort((a, b) => a.localeCompare(b));
  let waiting = 0;
  let changed = false;
  for (const file of files) {
    if (waiting >= AT_ONCE) {
      break;
    }
    const read = host.hierarchy.file(level, file, true);
    if (read === undefined) {
      waiting++;
      continue;
    }
    const text = read.notText ? '' : read.text;
    if (folder.read.get(file)?.text !== text) {
      folder.read.set(file, { text, types: language.typesIn(text, file).map(type => ({ ...type, file })) });
      changed = true;
    }
  }
  const there = new Set(files);
  for (const file of folder.read.keys()) {
    if (!there.has(file)) {
      folder.read.delete(file);
      changed = true;
    }
  }
  const coming = waiting > 0;
  if (!changed && coming === folder.found.coming) {
    return false;
  }
  const types = files.flatMap(file => folder.read.get(file)?.types ?? []);
  const shown = [...(language.joined?.(types) ?? types)].sort(
    (a, b) => a.name.localeCompare(b.name) || a.fullName.localeCompare(b.fullName) || a.file.localeCompare(b.file),
  );
  folder.found = foundOf(shown, coming);
  return true;
}

/** Keeps what is known of the types of a canvas as it is while the canvas shows: tell is called whenever it changed.
    Answers how to stop. */
export function watchTypes(
  language: StructureLanguage,
  host: ToolHost,
  canvas: () => Item,
  tell: () => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const again = (): void => {
    if (stopped) {
      return;
    }
    clearTimeout(timer);
    if (readTypes(language, host, canvas(), again)) {
      tell();
    }
    /* the texts that are on their way are looked for soon, and a change from outside now and then */
    timer = setTimeout(again, typesOf(host, canvas()).coming ? 150 : 2000);
  };
  const stop = host.hierarchy.onArrive(again);
  again();
  return () => {
    stopped = true;
    clearTimeout(timer);
    stop();
  };
}
