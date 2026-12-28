/* What the worker of the ADP tool language is asked, and how a file is named to it (worker/worker.ts,
   service/service.ts): plain data, which is copied from one thread to the other. */
/** One thing asked of the language service about a file as it shows. */
export interface AtdAsked {
  /** what is wrong in the text, or what the protocol names: hover, completion, definition, references, rename */
  readonly do: 'check' | 'hover' | 'completion' | 'definition' | 'references' | 'rename';
  /** what the protocol calls the file */
  readonly uri: string;
  readonly text: string;
  /** the place asked about, lines and characters from 0; none for a check */
  readonly position?: { readonly line: number; readonly character: number };
  /** what the protocol's request says beside the file and the place, as the new name of a rename */
  readonly more?: Readonly<Record<string, unknown>>;
  /** the files beside it that a description may be made of or tested with, by their names, with their texts: its
      parts, what it imports and its traces, which the language service reads as it would from a disk */
  readonly beside: Readonly<Record<string, string>>;
}

/** Whether a file of a folder is a description, which may be a part of the one asked about or imported by it. */
export const isDescription = (name: string): boolean => name.endsWith('.atd');
/** The names of the files of a folder that descriptions name in their texts, as the grammar a binding reads a file
    with, and the traces of each description (`<name>.trace.json` beside `<name>.atd`): what the language service
    reads beside the descriptions themselves. */
export function namedIn(texts: readonly string[], descriptions: readonly string[], names: readonly string[]): string[] {
  const quoted = new Set(texts.flatMap(text => [...text.matchAll(/"([^"\\/\n]{1,200})"/g)].map(found => found[1])));
  const traces = new Set(descriptions.map(name => `${name.slice(0, -'.atd'.length)}.trace.json`));
  return names.filter(name => !isDescription(name) && (quoted.has(name) || traces.has(name)));
}
/* the origin of the tool type a description is of: the one its tool construct names, or the one it is a part of */
const ORIGIN = /^[ \t]*(?:part[ \t]+of|diagram|designer|editor)[ \t]+([A-Za-z0-9._-]+\/[A-Za-z0-9._/-]+)/m;
/** The origin of the tool type a description is of, or is a part of: undefined where its text names none. */
export const originOf = (text: string): string | undefined => ORIGIN.exec(text)?.[1];
/** The descriptions of a folder that one description is read with, of all of them by their names with their texts:
    those that name its origin anywhere, as its root and its parts do, and those which it or one of them names in
    quotes, as what it imports, and so on. All of them where its text names no origin: more than are needed, never
    fewer. The language service checks every description it is handed, so a folder of many tool types is not handed
    over whole for one of them. */
export function readWith(text: string, descriptions: Readonly<Record<string, string>>): string[] {
  const origin = originOf(text);
  const names = Object.keys(descriptions);
  if (origin === undefined) {
    return names;
  }
  const read = new Set(names.filter(name => descriptions[name]?.includes(origin)));
  for (let grew = true; grew;) {
    grew = false;
    const texts = [text, ...[...read].map(name => descriptions[name] ?? '')];
    for (const name of names) {
      if (!read.has(name) && texts.some(one => one.includes(`"${name}"`))) {
        read.add(name);
        grew = true;
      }
    }
  }
  return names.filter(name => read.has(name));
}
/* the most of them that are handed over, and the most text in all: a folder with more gets no more */
export const MOST_BESIDE = 300;
export const MOST_BESIDE_TEXT = 8_000_000;

/** The name of a file in its folder, by a path or an address of either system. */
export const nameIn = (path: string): string => path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
