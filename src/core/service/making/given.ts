/* How elements are written as the files of a project (project-format.md): every level a folder with its .adp, every
   other element the file or the folder its kind is kept as, with what its tool starts a new one with. The New Project
   wizard of a real workspace writes its hierarchy this way (src/core/service/workspace/create.ts), and so does the guest
   of a shared view the items its host sends (src/core/service/backends/guest/project.ts). Nothing here writes a file. */
import { keptOf } from '../example/kept';
import { catalogue } from '../catalogue';
import { folderOf } from './project';
import { starterOf } from './starters';
import { once } from '../../loader/set';
import { newDiskName } from '../../disk/names';
import type { Folder, Part } from '../../disk/project';
import { SHARED_HEADER } from '../../disk/pairs-of';
import type { Settings } from '../../platform/adp-file';
import type { Kind } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { isOwnAdp, keptName } from '../../storage/rules/names-and-paths';
import { toolOf as typeOf } from '../../platform/kind';
import { present, nonEmpty } from '../../platform/present';

/* A kind with a tool and no files of its own is kept as one file; any other is a folder. */
export const asFolder = (kind: Pick<Kind, 'storedSuffix' | 'storedFiles' | 'tool'>): boolean =>
  !kind.storedSuffix && (!kind.tool || kind.storedFiles.length > 0);

/* the kinds as the tools have them, by their names; a real workspace shows the file of many of them as text */
const tools = once(() => new Map(catalogue().kinds.map(kind => [kind.name, kind])));
const toolKind = (kindName: string): Kind | undefined => tools().get(kindName);
/* The file a document is kept as, by the kind it is of: text that ends in a line end, and what a tool reads as JSON
   over several lines, so that a change to it is a change of a few lines. A file that is no text (Kind.binary) is not
   written as one: it is empty until its bytes are. */
export function keptAs(kindName: string, document: string): string {
  const kind = toolKind(kindName);
  return kind?.binary ? '' : keptOf(kind ?? { tool: '', storedSuffix: '' }, document, () => '');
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
  const starts = nonEmpty(document) ?? starterOf(kind.name, name) ?? '';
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
  /* the tools that were added to it, by their types without a version */
  tools?: readonly string[];
  disk?: string;
  accepts?: readonly string[];
  document?: string | undefined;
  canvas?: Settings['canvas'];
  children: readonly Given[];
}

/* The part an element that is given is written as, with the parts it holds: a level is a folder with its .adp, every
   other element the file or the folder its kind is kept as. */
export function partOf(given: Given, disk: string, kinds: ReadonlyMap<string, Kind>): Part {
  const kind = present(kinds.get(given.kind), 'kinds.get(given.kind)');
  const part: Part = { id: given.id, name: given.name, kind: kind.type, disk, entered: true };
  if (given.icon) {
    part.icon = given.icon;
  }
  if (given.colour) {
    part.colour = given.colour;
  }
  if (!asFolder(kind)) {
    if (given.tools?.length) {
      part.tools = [...given.tools];
    }
    part.text = keptAs(kind.name, given.document ?? '');
    /* a kind that is kept as an .adp of its own says its id, name, kind and icon in that file */
    if (isOwnAdp(kind)) {
      part.adp = true;
    }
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
  if (given.tools?.length) {
    settings.tools = [...given.tools];
  }
  const accepts = (given.accepts ?? []).flatMap(taken => kinds.get(taken)?.type ?? []).map(typeOf);
  if (accepts.length) {
    settings.accepts = accepts;
  }
  /* the document of a kind that is kept as the files of a folder is the first of them, and a web page is its three */
  const started = startedAs(kind, given.name, given.document);
  Object.assign(settings, started.keys);
  const folder: Folder = {
    settings,
    parts: [],
    beside: new Map([...started.files].map(([file, starts]) => [keptName(file, disk), starts])),
  };
  const taken = [...folder.beside.keys()];
  for (const child of given.children) {
    const of = present(kinds.get(child.kind), 'kinds.get(child.kind)');
    const named = nonEmpty(child.disk) ?? newDiskName(child.name, asFolder(of) ? '' : of.storedSuffix, taken);
    taken.push(named);
    folder.parts.push(partOf(child, named, kinds));
  }
  part.folder = folder;
  return part;
}
