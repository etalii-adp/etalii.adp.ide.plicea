/* Plicea's own sources as the worker holds them (scripts/plicea-sources.mjs), as a tree of files in which the code of the
   tool that is built has the place it would have in Plicea's repository: src/tools/external/<tool>/<version>/, or
   beside the version Plicea comes with where it is a new version of that one. So it imports what it needs by the same
   paths, and is checked against the very code it will run with. */
import { sources } from 'plicea:sources';
import type { ToolCode } from '../format/work';

export interface Plicea {
  readonly files: Readonly<Record<string, string>>;
  readonly lent: { readonly client: ReadonlySet<string>; readonly service: ReadonlySet<string> };
  readonly held: ReadonlySet<string>;
  /** the names modules of Plicea had before, by which a tool may still know them, each with the one it has */
  readonly formerly: Readonly<Record<string, string>>;
  /** the folder of the newest version of each tool Plicea comes with, by its id */
  readonly tools: ReadonlyMap<string, string>;
}

/* the parts of the path of a tool's file: src/tools/<set>/<tool>/<version>/<file> */
function partsOf(path: string): { base: string; tool: string; folder: string; file: string } | undefined {
  const parts = path.split('/');
  const at = path.startsWith('src/tools/') ? parts.findIndex(part => /^\d+\.\d+\.\d/.test(part)) : -1;
  const tool = parts[at - 1];
  return at > 3 && tool
    ? {
        base: parts.slice(0, at).join('/'),
        tool,
        folder: parts.slice(0, at + 1).join('/'),
        file: parts.slice(at + 1).join('/'),
      }
    : undefined;
}

let made: Promise<Plicea> | undefined;
/** Plicea's sources, unpacked when they are first asked for. */
export function plicea(): Promise<Plicea> {
  made ??= sources().then(({ files, lent, held, formerly }) => {
    const tools = new Map<string, string>();
    for (const path of Object.keys(files)) {
      const of = partsOf(path);
      if (of?.file === 'tool.ts') {
        tools.set(of.tool, of.folder);
      }
    }
    return {
      files,
      lent: { client: new Set(lent.client), service: new Set(lent.service) },
      held: new Set(held),
      formerly,
      tools,
    };
  });
  return made;
}

const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));

/** The folder the code of a tool of an id and a version has in the tree. */
export function placeOf(known: Plicea, tool: string, version: string): string {
  const there = known.tools.get(tool);
  return `${there ? parentOf(there) : `src/tools/external/${tool}`}/${version}`;
}

/** The files of a tool with those of Plicea, by their paths from the root of the tree. */
export class Tree {
  readonly folder: string;
  readonly own: ReadonlyMap<string, string>;
  private readonly known: Plicea;
  private folders: Set<string> | undefined;

  constructor(known: Plicea, { doc, files, beside = {} }: ToolCode) {
    this.known = known;
    this.folder = placeOf(known, doc.tool, doc.version);
    const own = new Map(Object.entries(files).map(([path, text]) => [`${this.folder}/${path}`, text]));
    for (const [tool, other] of Object.entries(beside)) {
      if (tool !== doc.tool) {
        for (const [path, text] of Object.entries(other.files)) {
          own.set(`${placeOf(known, tool, other.version)}/${path}`, text);
        }
      }
    }
    this.own = own;
  }

  text(path: string): string | undefined {
    return this.own.get(path) ?? this.known.files[path] ?? this.formerText(path);
  }
  /* the text of a module at the name it had before, for the check of the types: all of what it is now */
  private formerText(path: string): string | undefined {
    const now = this.known.formerly[path.replace(/\.ts$/, '')];
    return now && path.endsWith('.ts')
      ? `export * from '${'../'.repeat(path.split('/').length - 1)}${now}';`
      : undefined;
  }
  has(path: string): boolean {
    return this.own.has(path) || Object.hasOwn(this.known.files, path);
  }
  isOwn(path: string): boolean {
    return path.startsWith(`${this.folder}/`);
  }
  hasFolder(path: string): boolean {
    if (!this.folders) {
      this.folders = new Set();
      for (const file of [...Object.keys(this.known.files), ...Object.keys(this.known.formerly), ...this.own.keys()]) {
        for (let at = parentOf(file); at && !this.folders.has(at); at = at.includes('/') ? parentOf(at) : '') {
          this.folders.add(at);
        }
      }
    }
    return this.folders.has(path);
  }

  /** The module an import of the texts of a folder leads to (folder-texts:<folder>, scripts/folder-texts.mjs), from the
      file that has it; nothing where the folder holds none. */
  textsReached(from: string, named: string): string | undefined {
    const folder = this.pathOf(from, named);
    return this.hasFolder(folder) ? folder + TEXTS : undefined;
  }
  /** What such a module holds: the texts by their paths from the folder, without the .txt they are kept with. */
  textsOf(module: string): Record<string, string> {
    const at = module.slice(0, 1 - TEXTS.length);
    const texts: Record<string, string> = {};
    for (const [path, text] of [...Object.entries(this.known.files), ...this.own]) {
      if (path.startsWith(at) && path.endsWith('.txt')) {
        texts[path.slice(at.length, -'.txt'.length)] = text;
      }
    }
    return texts;
  }
  /** The path an import names, from the file that has it. */
  private pathOf(from: string, named: string): string {
    const parts = parentOf(from).split('/');
    for (const part of named.split('/')) {
      if (part === '..') {
        parts.pop();
      } else if (part !== '.') {
        parts.push(part);
      }
    }
    return parts.join('/');
  }
  /** The file an import names, from the file that has it; nothing where there is none. */
  reached(from: string, named: string): string | undefined {
    const said = this.pathOf(from, named);
    const path = this.known.formerly[said] ?? said;
    return ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
      .map(ending => path + ending)
      .find(one => /\.(?:tsx?|json)$/.test(one) && this.has(one));
  }
}

/* the ending of the module that holds the texts of a folder, which is no file of the tree */
const TEXTS = '/*texts';
/** Whether a module of a side is the texts of a folder. */
export const holdsTexts = (path: string): boolean => path.endsWith(TEXTS);

/** The name a module is lent by: its path without its ending and without the version of the tool it is of. */
export function lentName(path: string): string {
  const of = partsOf(path);
  return (of ? `${of.base}/${of.file}` : path).replace(/\.tsx?$/, '').replace(/\/index$/, '');
}

/** The tool a file is of, by its path in the tree. */
export const toolAt = (path: string): string | undefined => partsOf(path)?.tool;
/** The file of a tool, by its path in the folder of its version. */
export const faceOf = (path: string): string => partsOf(path)?.file ?? path;
