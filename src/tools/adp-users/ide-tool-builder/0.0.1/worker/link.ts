/* Follows the code of a tool from the files a side of it starts from, and says what each import leads to: a file of the
   tool, a module Plicea lends that side, or the public file of another tool, as Plicea's own build does
   (scripts/tool-modules.mjs, scripts/tool-package.mjs). What cannot be there when the tool runs is a finding. */
import type { CodeFinding } from '../format/work';
import { type TypeScript, importsIn, lineAt } from './compiler';
import { type Plicea, type Tree, faceOf, holdsTexts, lentName, toolAt } from './plicea';

export type Side = 'client' | 'service' | 'worker';

/* what each side reads of a tool: the name its package exports, the name in the file and the files that may have it */
const EXPORTS: Readonly<Record<'client' | 'service', ReadonlyArray<readonly [string, string, string]>>> = {
  client: [
    ['client', 'tool', 'client/client.ts'],
    ['service', 'tool', 'service/service.ts'],
    ['reads', 'reads', 'client/reads.ts'],
    ['part', 'part', 'client/part.ts'],
  ],
  service: [
    ['service', 'tool', 'service/service.ts'],
    ['reads', 'reads', 'client/reads.ts'],
    ['reader', 'reader', 'disk/html.ts'],
  ],
};
/* what the disk/ folder adds to what tool.ts says (scripts/tool-needs.mjs, DISK_PARTS) */
const DISK_PARTS = [
  ['newExampleFile', 'disk/starter.ts'],
  ['newEmptyFile', 'disk/starter.ts'],
  ['newFolder', 'disk/starter.ts'],
  ['wizard', 'disk/wizard.ts'],
  ['form', 'disk/disk.ts'],
  ['folder', 'disk/disk.ts'],
  ['unnamed', 'disk/disk.ts'],
] as const;
const FACES = {
  client: ['public.ts', 'client/public.ts', 'disk/public.ts'],
  service: ['public.ts', 'service/public.ts', 'disk/public.ts'],
  worker: [],
} as const satisfies Record<Side, readonly string[]>;
export const WORK = 'worker/worker.ts';
/* an import of the texts of a folder, as the templates of a disk/wizard.ts */
const FOLDER_TEXTS = 'folder-texts:';

/** What a side exports, as pairs of its name and the module with the name in it. */
export interface Exported {
  /** the parts of the statement beside tool.ts, each with the file it is from */
  readonly parts: ReadonlyArray<readonly [name: string, file: string]>;
  readonly named: ReadonlyArray<readonly [name: string, from: string, file: string]>;
  readonly faces: readonly string[];
}
/** What a side of a tool exports, read from the names its files export. */
export function exportedBy(tree: Tree, side: 'client' | 'service'): Exported {
  const has = (file: string): boolean => tree.own.has(`${tree.folder}/${file}`);
  const says = (file: string, name: string): boolean =>
    new RegExp(String.raw`^export (?:const|function|let) ${name}\b`, 'm').test(
      tree.text(`${tree.folder}/${file}`) ?? '',
    );
  return {
    parts: DISK_PARTS.filter(([name, file]) => has(file) && says(file, name)),
    named: EXPORTS[side].filter(([, , file]) => has(file)),
    faces: FACES[side].filter(has),
  };
}

/** What an import of a file leads to: a file of the tree, or a module that is lent, by its name. */
export type Leads = { readonly file: string } | { readonly lent: string };
export interface Linked {
  /** the files of the side, each with what its imports lead to, by what they name */
  readonly files: ReadonlyMap<string, ReadonlyMap<string, Leads>>;
  /** what it takes of what is lent: the names by module */
  readonly imports: Readonly<Record<string, readonly string[]>>;
  readonly findings: readonly CodeFinding[];
}

/** How the imports of a side are answered beside the tool's own files. */
export interface Linking {
  /** true where the modules of Plicea and of other tools are taken as they are and not lent, as in a test */
  readonly whole?: boolean;
  /** the packages of npm that can be had then */
  readonly packages?: ReadonlySet<string>;
}

class Linker {
  private readonly files = new Map<string, Map<string, Leads>>();
  private readonly imports = new Map<string, Set<string>>();
  private readonly findings: CodeFinding[] = [];

  private readonly ts: TypeScript;
  private readonly known: Plicea;
  private readonly tree: Tree;
  private readonly side: Side;
  private readonly needs: ReadonlySet<string>;
  private readonly how: Linking;
  constructor(ts: TypeScript, known: Plicea, tree: Tree, side: Side, needs: ReadonlySet<string>, how: Linking) {
    this.ts = ts;
    this.known = known;
    this.tree = tree;
    this.side = side;
    this.needs = needs;
    this.how = how;
  }

  follow(starts: readonly string[]): Linked {
    for (const start of starts) {
      this.visit(start);
    }
    return {
      files: this.files,
      imports: Object.fromEntries(
        [...this.imports]
          .sort(([one], [other]) => (one < other ? -1 : 1))
          .map(([name, names]) => [name, [...names].sort((one, other) => (one < other ? -1 : 1))]),
      ),
      findings: this.findings,
    };
  }

  private visit(path: string): void {
    if (this.files.has(path)) {
      return;
    }
    const leads = new Map<string, Leads>();
    this.files.set(path, leads);
    const text = this.tree.text(path) ?? '';
    if (path.endsWith('.json') || holdsTexts(path)) {
      return;
    }
    if (path.endsWith('.tsx')) {
      this.take(path, leads, 'preact/jsx-runtime', ['*'], () => undefined);
    }
    for (const { module, names, types, at } of importsIn(this.ts, path, text)) {
      if (!types) {
        this.take(path, leads, module, names, message => {
          if (this.tree.isOwn(path)) {
            this.findings.push({
              path: path.slice(this.tree.folder.length + 1),
              ...lineAt(text, at),
              message,
              severity: 'error',
            });
          }
        });
      }
    }
  }

  private take(
    path: string,
    leads: Map<string, Leads>,
    module: string,
    names: readonly string[],
    refuse: (message: string) => void,
  ): void {
    const lend = (name: string): void => {
      leads.set(module, { lent: name });
      const has = this.imports.get(name) ?? new Set();
      names.forEach(one => has.add(one));
      this.imports.set(name, has);
    };
    if (module.startsWith(FOLDER_TEXTS)) {
      const folder = module.slice(FOLDER_TEXTS.length);
      const texts = this.tree.textsReached(path, folder);
      if (texts) {
        leads.set(module, { file: texts });
        this.visit(texts);
      } else {
        refuse(`There is no folder ${folder}.`);
      }
      return;
    }
    if (!module.startsWith('.')) {
      const refused = this.packageRefused(module);
      if (refused) {
        refuse(refused);
      }
      lend(module);
      return;
    }
    const reached = this.tree.reached(path, module);
    if (!reached) {
      refuse(`${module} is not there.`);
      return;
    }
    if (this.how.whole || this.tree.isOwn(reached)) {
      leads.set(module, { file: reached });
      this.visit(reached);
      return;
    }
    const refused = this.moduleRefused(reached);
    if (refused) {
      refuse(refused);
    }
    lend(lentName(reached));
  }

  private packageRefused(name: string): string {
    if (this.how.whole) {
      return '';
    }
    if (this.side === 'worker') {
      return `The worker of a tool that is built here takes no package of npm, and it imports ${name}.`;
    }
    const lent = this.known.lent[this.side];
    if (lent.has(name)) {
      return '';
    }
    const packages = [...lent].filter(one => !one.startsWith('src/')).join(', ');
    return `Plicea does not lend the package ${name} to the ${this.side === 'client' ? 'pages' : 'service'}, and a tool that is built here brings none. It lends ${packages}.`;
  }

  /* why a file of Plicea or of another tool cannot be had, or nothing where it can */
  private moduleRefused(path: string): string {
    if (this.side === 'worker') {
      return `The worker of a tool takes nothing of Plicea or of another tool but types, and it imports ${path}.`;
    }
    const name = lentName(path);
    const tool = toolAt(path);
    if (!tool || this.known.held.has(name)) {
      return this.known.lent[this.side].has(name)
        ? ''
        : `Plicea does not lend ${path} to the ${this.side === 'client' ? 'pages' : 'service'} of a tool. Find what it lends with tool_builder_find_api.`;
    }
    const face = faceOf(path);
    if (!(FACES[this.side] as readonly string[]).includes(face)) {
      return `${path} is no public file of ${tool} for the ${this.side === 'client' ? 'pages' : 'service'}: those are ${FACES[this.side].join(', ')}.`;
    }
    return this.needs.has(tool)
      ? ''
      : `${tool} is not among the tools this one needs. Add it with add_need, so that Plicea has it when the tool runs.`;
  }
}

/** Follows what a side of the tool takes from these files. */
export const linked = (
  ts: TypeScript,
  known: Plicea,
  tree: Tree,
  side: Side,
  starts: readonly string[],
  needs: ReadonlySet<string>,
  how: Linking = {},
): Linked => new Linker(ts, known, tree, side, needs, how).follow(starts);

/** The files a side of the tool starts from. */
export function startsOf(tree: Tree, side: 'client' | 'service'): string[] {
  const { parts, named, faces } = exportedBy(tree, side);
  const files = ['tool.ts', ...parts.map(([, file]) => file), ...named.map(([, , file]) => file), ...faces];
  return [...new Set(files)].map(file => `${tree.folder}/${file}`).filter(path => tree.has(path));
}
