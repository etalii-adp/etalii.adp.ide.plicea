/* What the New Project wizard writes in a real workspace (FR-017, FR-023; research R19; project-format.md): the
   hierarchy its answers make (wizard-plan.ts), as the files of a project. Every level is a folder with its .adp,
   every other element the file or the folder its kind is kept as, with what its tool starts a new one with, and the
   root has the .gitignore and .gitattributes a project needs for git. Nothing here writes a file. */
import { keptOf } from '../backends/_example/kept';
import { catalogue } from '../backends/common/catalogue';
import { folderOf } from '../common/project';
import { starterOf } from '../common/starters';
import { planOf, type Plan, type Planned } from '../common/wizard-plan';
import { newDiskName } from '../disk/names';
import { writeProject, type Folder, type Part } from '../disk/project';
import { ATTRIBUTES_FILE, IGNORE_FILE, newAttributesFile, newIgnoreFile } from '../disk/root-files';
import { SHARED_HEADER, type Settings } from '../disk/settings';
import type { CatalogueSnapshot, Kind, ProjectWizard } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { newShortGuid } from '../../storage/ids';
import { SETTINGS_FILE } from '../../storage/rules';
import { toolOf as typeOf } from '../../tools/kind';

/* A kind with a tool and no files of its own is kept as one file; any other is a folder. */
export const asFolder = (kind: Pick<Kind, 'storedSuffix' | 'storedFiles' | 'tool'>): boolean =>
  !kind.storedSuffix && (!kind.tool || kind.storedFiles.length > 0);

/* the kinds as the tools have them, by their names; a real workspace shows the file of many of them as text */
let tools: Map<string, Kind> | undefined;
const toolKind = (kindName: string): Kind | undefined =>
  (tools ??= new Map(catalogue().kinds.map(kind => [kind.name, kind]))).get(kindName);
/* The file a document is kept as, by the kind it is of: text that ends in a line end, and what a tool reads as JSON
   over several lines, so that a change to it is a change of a few lines. */
export function keptAs(kindName: string, document: string): string {
  return keptOf(toolKind(kindName) ?? { tool: '', storedSuffix: '' }, document, () => '');
}

/* what a new element that is kept as the files of a folder starts with: its files, and what its .adp says of it
   beside what every .adp says */
export interface Started {
  files: Map<string, string>;
  keys: Pick<Settings, 'from' | 'components' | 'sections'>;
}
/* The files of a new element of a kind that is kept as the files of a folder, from the document it starts with or else
   the one its tool starts a new one with. The document is the first of the files; a kind whose tool provides a folder
   form (a web page) is the files that form writes and the keys of its .adp (project-format.md, section 12). */
export function startedAs(kind: Pick<Kind, 'name' | 'storedFiles'>, name: string, document?: string): Started {
  const starts = document || (starterOf(kind.name, name) ?? '');
  const of = toolKind(kind.name);
  const form = of && folderOf(of);
  if (form) {
    const started = JSON.parse(starts || '{}') as unknown;
    const written = form.write(name, started);
    /* what is empty is not written in the .adp */
    const keys = Object.fromEntries(
      Object.entries(form.settings(started)).filter(([, value]) => (Array.isArray(value) ? value.length : value)),
    ) as Started['keys'];
    return { files: new Map(form.files.map(file => [file, written[file] ?? ''])), keys };
  }
  const kept = keptAs(kind.name, starts);
  return { files: new Map(kind.storedFiles.map((file, at) => [file, at ? '' : kept])), keys: {} };
}

export interface NewProject {
  plan: Plan;
  /* the text of every file of the project, by its path from the root folder */
  files: Map<string, string>;
}

/* An element as it is given to be written: what it is, the kinds it takes, the document it starts with (else the one
   its tool starts a new one with), what is on its canvas, and the elements it holds. `disk` is its name on disk, where
   that is not made from its name. */
export interface Given {
  id: string;
  name: string;
  /* its kind, by name */
  kind: string;
  icon?: string;
  colour?: string;
  disk?: string;
  accepts?: readonly string[];
  document?: string;
  canvas?: Settings['canvas'];
  children: readonly Given[];
}

/* The part an element that is given is written as, with the parts it holds: a level is a folder with its .adp, every
   other element the file or the folder its kind is kept as. */
export function partOf(given: Given, disk: string, kinds: ReadonlyMap<string, Kind>): Part {
  const kind = kinds.get(given.kind)!;
  const part: Part = { id: given.id, name: given.name, kind: kind.type, disk, entered: true };
  if (given.icon) part.icon = given.icon;
  if (given.colour) part.colour = given.colour;
  if (!asFolder(kind)) {
    part.text = keptAs(kind.name, given.document ?? '');
    /* a kind that is kept as an .adp of its own says its id, name, kind and icon in that file */
    if (kind.storedSuffix === SETTINGS_FILE) part.adp = true;
    return part;
  }
  const settings: Settings = {
    header: [SHARED_HEADER],
    id: part.id,
    name: part.name,
    kind: kind.type,
    children: [],
    canvas: [...(given.canvas ?? [])],
  };
  const accepts = (given.accepts ?? []).flatMap(taken => kinds.get(taken)?.type ?? []).map(typeOf);
  if (accepts.length) settings.accepts = accepts;
  /* the document of a kind that is kept as the files of a folder is the first of them, and a web page is its three */
  const started = startedAs(kind, given.name, given.document);
  Object.assign(settings, started.keys);
  const folder: Folder = { settings, parts: [], beside: started.files };
  const taken = [...kind.storedFiles];
  for (const child of given.children) {
    const of = kinds.get(child.kind)!;
    const named = child.disk || newDiskName(child.name, asFolder(of) ? '' : of.storedSuffix, taken);
    taken.push(named);
    folder.parts.push(partOf(child, named, kinds));
  }
  part.folder = folder;
  return part;
}

/* the files of a project the wizard makes, of the kinds a real workspace has */
export function newProject(
  wizard: ProjectWizard,
  real: CatalogueSnapshot,
  name: string,
  request: { readonly sizeId: string; readonly optionIds: readonly string[]; readonly recipeIds: readonly string[] },
): NewProject {
  const kinds = new Map(real.kinds.map(kind => [kind.name, kind]));
  const plan = planOf(wizard, kind => kinds.get(kind), name, request);
  const given = (planned: Planned): Given => ({
    id: newShortGuid(),
    name: planned.name,
    kind: planned.kind,
    icon: planned.icon,
    disk: planned.file,
    accepts: planned.accepts,
    document: planned.document,
    children: planned.children.map(given),
  });
  const root = partOf(given(plan.root), '', kinds);
  root.folder!.beside.set(IGNORE_FILE, newIgnoreFile());
  root.folder!.beside.set(ATTRIBUTES_FILE, newAttributesFile());
  return { plan, files: writeProject(root) };
}
