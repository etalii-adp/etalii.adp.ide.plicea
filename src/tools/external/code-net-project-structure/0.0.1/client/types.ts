/* What a page knows of the C# types at and below the folder of a canvas: read from the C# files there by library-dotnet,
   the way a class view lists them before anything is built. The files are those the hierarchy holds as items and every
   other .cs file the program finds there, but what a build makes (bin and obj). They are read a few at a time and each
   again when it changed, and what is known is told to what shows it. */
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { joinedTypes, typesInSource, type SourceType } from '../../../../libraries/library-dotnet/0.0.1/public';

/* the kind of a C# file of the hierarchy */
const CSHARP = 'csharp';
/* how many files are asked for at once */
const AT_ONCE = 12;

/** A type, with the file that declares it, by its path from the folder of the canvas. */
export interface FoundType extends SourceType {
  readonly file: string;
}
/** What is known of the types of a folder: all of them by name, and whether files are still on their way. */
export interface FoundTypes {
  readonly types: readonly FoundType[];
  readonly byName: ReadonlyMap<string, FoundType>;
  readonly coming: boolean;
}

interface Folder {
  /* the files the program found, and the state of the hierarchy it was asked in */
  listed: readonly string[];
  asked: string;
  /* each file as it was last read */
  readonly read: Map<string, { text: string; types: readonly FoundType[] }>;
  found: FoundTypes;
}
const folders = new WeakMap<ToolHost, Map<string, Folder>>();
const NONE: FoundTypes = { types: [], byName: new Map(), coming: true };

function folderOf(host: ToolHost, canvas: Item): Folder {
  let kept = folders.get(host);
  if (!kept) {
    folders.set(host, (kept = new Map()));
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
/* a file below the folder that a person wrote: none of another folder, and none a build made */
const isSource = (path: string): boolean => !path.startsWith('../') && !/(^|\/)(bin|obj)\//i.test(path);

/** The types of the folder of a canvas as they are known. */
export const typesOf = (host: ToolHost, canvas: Item): FoundTypes => folderOf(host, canvas).found;

/* Reads what can be read now; answers whether what is known changed. */
export function readTypes(host: ToolHost, canvas: Item, tell: () => void): boolean {
  const folder = folderOf(host, canvas);
  const level = canvas.parent;
  if (!level) {
    return false;
  }
  const items = host.hierarchy
    .everyItem()
    .filter(one => one.kind === CSHARP && isUnder(one, level))
    .map(one => host.hierarchy.addressOf(canvas, one));
  /* the files that are no items are listed again whenever the hierarchy has others than it had */
  const now = `${host.hierarchy.everyItem().length} ${items.join('|')}`;
  if (folder.asked !== now) {
    folder.asked = now;
    host.hierarchy.filesEnding(canvas, '.cs').then(
      files => {
        folder.listed = files;
        tell();
      },
      /* a page that lists no files has those of the hierarchy */
      () => undefined,
    );
  }
  const files = [...new Set([...items, ...folder.listed])].filter(isSource).sort((a, b) => a.localeCompare(b));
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
      folder.read.set(file, { text, types: typesInSource(text).map(type => ({ ...type, file })) });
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
  const types = joinedTypes(files.flatMap(file => folder.read.get(file)?.types ?? []));
  folder.found = { types, byName: new Map(types.map(type => [type.fullName, type])), coming };
  return true;
}

/** Keeps what is known of the types of a canvas as it is while the canvas shows: tell is called whenever it changed.
    Answers how to stop. */
export function watchTypes(host: ToolHost, canvas: () => Item, tell: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const again = (): void => {
    if (stopped) {
      return;
    }
    clearTimeout(timer);
    if (readTypes(host, canvas(), again)) {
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
