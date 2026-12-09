/* The tool sets the shared code works with (etalii.adp spec 110, FR-020, FR-021, contracts/tool-set.md): what an entry
   point hands it, so that no module of the shared code imports a set's gatherers. Each set's gatherers make its set
   (src/tools/<set>/service/tools-set.ts, written by tools.mjs); an entry point gives the sets it is made with
   (provideTools), in a module of its own that it imports first (its tools-given.ts), so that a module that reads them
   as it is loaded finds them there. checks.mjs holds that no other module imports a gatherer. */
import type { SharedForm } from '../core/storage/collaborate/forms';
import type { DiskForm, FolderForm, FolderReader } from './disk';
import type { ToolKind, WizardPart } from './kind';
import type { InsideForm } from './service/inside';

/* what a set of tools offers the shared code of both sides and of the service */
export interface ToolSet {
  /* its kinds, in the order of its catalogue */
  readonly kinds: readonly ToolKind[];
  /* the kinds a team thinks with, in the order the New Project wizard offers them */
  readonly offered: readonly ToolKind[];
  readonly wizard: readonly WizardPart[];
  readonly starters: Readonly<Record<string, (name: string) => unknown>>;
  /* the forms on disk, by the type of their kind: an .adp of its own, and the files of a folder */
  readonly forms: Readonly<Record<string, DiskForm<unknown>>>;
  readonly folders: Readonly<Record<string, FolderForm<unknown>>>;
  /* the type of the kind a file that names no kind is read as, where a tool of the set reads it */
  readonly unnamed?: string;
  /* what keeps a tool from reading a document, by the name of its kind */
  readonly reads: Readonly<Record<string, (document: unknown) => string | undefined>>;
  /* how a collaboration shares a document, and how a document holds items of its own, by the type of its kind */
  readonly collaborate: readonly SharedForm[];
  readonly insides: Readonly<Record<string, InsideForm<unknown>>>;
}

/* what an entry point gives: the set of the user portal, the administration portal's where it serves that, and the
   readers of folders that read with a parser for Node, which the program alone holds */
export interface GivenTools {
  readonly user: ToolSet;
  readonly admin?: ToolSet;
  readonly readers?: Readonly<Record<string, FolderReader<unknown>>>;
}

let given: GivenTools | undefined;

export function provideTools(tools: GivenTools): void {
  given = tools;
}
const sets = (): GivenTools => {
  if (!given) throw new Error('No tool set was given: the entry point gives its sets first (provideTools)');
  return given;
};
/* the set of the user portal */
export const userTools = (): ToolSet => sets().user;
/* the set of the administration portal; none where the entry point serves no administration portal */
export const adminTools = (): ToolSet | undefined => sets().admin;
/* every set that was given */
export const allTools = (): readonly ToolSet[] => [sets().user, ...(sets().admin ? [sets().admin!] : [])];
export const readersGiven = (): Readonly<Record<string, FolderReader<unknown>>> => sets().readers ?? {};

/* one set of several, as one catalogue: a kind in two of them is a mistake */
export function merged(...all: readonly ToolSet[]): ToolSet {
  const names = all.flatMap(set => set.kinds.map(kind => kind.name));
  const twice = names.find((name, at) => names.indexOf(name) !== at);
  if (twice) throw new Error(`The kind ${twice} is in two tool sets`);
  const unnamed = all.flatMap(set => (set.unnamed ? [set.unnamed] : []));
  if (unnamed.length > 1) throw new Error(`${unnamed.join(' and ')} both read unnamed files`);
  return {
    kinds: all.flatMap(set => set.kinds),
    offered: all.flatMap(set => set.offered),
    wizard: all.flatMap(set => set.wizard),
    starters: Object.assign({}, ...all.map(set => set.starters)),
    forms: Object.assign({}, ...all.map(set => set.forms)),
    folders: Object.assign({}, ...all.map(set => set.folders)),
    unnamed: unnamed[0],
    reads: Object.assign({}, ...all.map(set => set.reads)),
    collaborate: all.flatMap(set => set.collaborate),
    insides: Object.assign({}, ...all.map(set => set.insides)),
  };
}
