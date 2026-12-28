/* Moves an item of the hierarchy, removes one, and renames its files. */
import * as text from '../text';
import type { DiskProject } from '../project';
import { LINK, type Node, leadsToOwn, readOnly, toolsAdded } from '../nodes';
import { userTools } from '../../../loader/set';
import { keptOf } from '../project/looked';
import {
  type Sheet,
  type Worked,
  bytesAt,
  entryFor,
  entryOf,
  filesOf,
  invalid,
  leaves,
  onDisk,
  ownPlaceLeft,
  sheetOf,
  untouched,
  written,
} from './sheets';
import type { Step } from '../write';
import {
  PREVIEW_FILE,
  SETTINGS_FILE,
  USER_SETTINGS_FILE,
  inSentence,
  keptNames,
} from '../../../storage/rules/names-and-paths';
import { levelOf, nameFree, own, suffixOf } from './add';
import { newDiskName, refusedIn } from '../../../disk/names';
import { join } from '../../../disk/errors';
import { nth, present } from '../../../platform/present';
import { wrappedRenamed } from './rename';
import { stat } from 'node:fs/promises';
import { Refused } from '../../../storage/backend';
import type { Entry } from '../../../platform/adp-file';
import { toolOf as typeOf } from '../../../platform/kind';
import { placedIn } from '../../../loader/relations';

/* The files the tools added to an element that is one file keep of it beside that file (ToolNamed.keeps), each with
   what it is called beside another file: they go where the element's file goes. Those of a folder are in it. */
async function keptBeside(
  disk: DiskProject,
  node: Node,
  path = '',
): Promise<ReadonlyArray<{ readonly from: string; readonly to: string }>> {
  if (node.found.folder) {
    return [];
  }
  const added = toolsAdded(node);
  const kept = Object.entries(userTools().added ?? {}).flatMap(([type, { keeps }]) =>
    keeps && added.includes(type)
      ? [{ from: keptOf(node, keeps), to: keptOf({ path, found: node.found }, keeps) }]
      : [],
  );
  const there = await Promise.all(kept.map(async one => ((await bytesAt(disk, one.from)) ? [one] : [])));
  return there.flat();
}
async function keptMoved(disk: DiskProject, node: Node, path: string): Promise<Step[]> {
  const kept = (await keptBeside(disk, node, path)).filter(one => one.from !== one.to);
  /* one that would take the place of another file stays where it is */
  const free = await Promise.all(kept.map(async one => ((await bytesAt(disk, one.to)) ? [] : [one])));
  return free.flat().map(one => ({ do: 'rename', ...one }));
}

/* the names a file or folder of a level cannot be given: what the level keeps for itself */
const KEPT_FILES = new Set([SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE]);
/* a name on disk as it was typed, refused where no file or folder can have it */
function diskNamed(given: string): string {
  const name = given.trim();
  if (!name) {
    throw invalid('A file name is required.');
  }
  if (/[\/]/.test(name)) {
    throw invalid('A file name cannot contain \\ or /');
  }
  return name;
}
/* a path in the folder of an element, as a person names a file or a folder in it: refused where it leaves that
   folder */
function inFolder(path: string): string {
  const parts = path.split('/').filter(part => part && part !== '.');
  if (parts.includes('..')) {
    throw invalid(`"${path}" is not in the folder.`);
  }
  return parts.join('/');
}

/* Another name on disk (Peter, 2026-12-15, Rename File): for the file or folder of an element, which keeps its name
   and its id, and whose entry in the .adp of its level names the file or folder by its new name; or, where a path is
   given, for a plain file or folder in the folder of an element, as the File System view shows it. A file of an
   element kept as one file keeps the ending of its kind, by which it is read as one. Nothing where the name is the one
   it has. */
export async function renameFile(
  disk: DiskProject,
  node: Node,
  given: string,
  inside = '',
): Promise<Worked<{ message: string }> | undefined> {
  const name = diskNamed(given);
  own(node);
  const at = inFolder(inside);
  if (at) {
    return renamePlain(disk, node, at, name);
  }
  const { found, parent } = node;
  if (!parent) {
    throw invalid('The folder of the project is renamed outside Plicea.');
  }
  if (disk.isLink(node)) {
    throw invalid(`${found.name} is a link: its folder is where its repository is.`);
  }
  disk.writable(node.path);
  untouched(disk, ...filesOf(node));
  if (name === found.disk) {
    return undefined;
  }
  const suffix = suffixOf(disk, node);
  if (suffix && (!name.endsWith(suffix) || name === suffix)) {
    throw invalid(`The file of this ${inSentence(disk.kind(node)?.label ?? 'item')} ends in ${suffix}.`);
  }
  const others = (await disk.names(parent.path)).filter(other => other !== found.disk);
  const refused = refusedIn(name, others);
  if (refused) {
    throw invalid(refused);
  }
  const path = join(parent.path, name);
  const sheet = await sheetOf(disk, parent);
  const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
  if (found.folder) {
    entry.folder = name;
  } else {
    entry.file = name;
  }
  return {
    label: `Rename ${found.disk} to ${name}`,
    steps: [
      { do: 'rename', from: node.path, to: path },
      ...wrappedRenamed(disk, node, path, name),
      ...(await keptMoved(disk, node, path)),
      ...written(sheet),
    ],
    answer: { message: '' },
  };
}

/* another name for a plain file or folder in the folder of an element: never what the level keeps for itself, nor a
   file the element is kept as, nor the file or folder of an element of the level */
async function renamePlain(
  disk: DiskProject,
  owner: Node,
  at: string,
  name: string,
): Promise<Worked<{ message: string }> | undefined> {
  if (!owner.found.folder) {
    throw invalid(`${owner.found.name} is a file, and holds none.`);
  }
  const cut = at.lastIndexOf('/');
  const [folder, was] = cut < 0 ? ['', at] : [at.slice(0, cut), at.slice(cut + 1)];
  if (KEPT_FILES.has(was)) {
    throw invalid(`${was} is kept by Plicea, and keeps its name.`);
  }
  if (!folder && keptNames(disk.kind(owner)?.storedFiles ?? [], disk.calledOf(owner)).includes(was)) {
    throw invalid(`${was} is a file ${owner.found.name} is kept as, and keeps its name.`);
  }
  if (!folder && (await disk.children(owner)).some(child => child.found.disk === was)) {
    throw invalid(`${was} is an item of ${owner.found.name}: Rename File of the item renames it.`);
  }
  const from = join(owner.path, at);
  disk.writable(from);
  untouched(disk, from);
  if (name === was) {
    return undefined;
  }
  if (!(await stat(await disk.absolute(from)).catch(() => null))) {
    throw new Refused('gone', `${at} is no longer there.`);
  }
  const there = folder ? join(owner.path, folder) : owner.path;
  const refused = refusedIn(
    name,
    (await disk.names(there)).filter(other => other !== was),
  );
  if (refused) {
    throw invalid(refused);
  }
  return {
    label: `Rename ${was} to ${name}`,
    steps: [{ do: 'rename', from, to: join(there, name) }],
    answer: { message: '' },
  };
}

/* A new empty file in the folder of an element, or in a plain folder in it (Peter, 2026-12-15, New > File in the File
   System view): refused where the folder has a file or folder of that name, and where the name is one the level keeps
   for itself. */
export async function addFile(
  disk: DiskProject,
  owner: Node,
  given: string,
  inside = '',
): Promise<Worked<{ message: string }>> {
  const name = diskNamed(given);
  own(owner);
  if (!owner.found.folder) {
    throw invalid(`${owner.found.name} is a file, and holds none.`);
  }
  if (disk.isLink(owner) && !leadsToOwn(owner)) {
    throw readOnly(owner);
  }
  if (KEPT_FILES.has(name)) {
    throw invalid(`${name} is kept by Plicea, and is made by it.`);
  }
  const within = inFolder(inside);
  const folder = within ? join(owner.path, within) : owner.path;
  const path = join(folder, name);
  disk.writable(path);
  untouched(disk, folder, path);
  if (within && !(await stat(await disk.absolute(folder)).catch(() => null))?.isDirectory()) {
    throw new Refused('gone', `${within} is no longer there.`);
  }
  const refused = refusedIn(name, await disk.names(folder));
  if (refused) {
    throw invalid(refused);
  }
  return {
    label: `Add ${name}`,
    steps: [{ do: 'write', path, bytes: text.fresh(''), base: null }],
    answer: { message: '' },
  };
}

/* An element is deleted with everything under it: its file or folder, its entry, and what the canvas of its level
   has of it. */
export async function remove(disk: DiskProject, node: Node): Promise<Worked<{ message: string }>> {
  const { found, parent } = own(node);
  if (!parent) {
    throw invalid('The project root stays');
  }
  untouched(disk, ...filesOf(node));
  /* a link is deleted, and nothing of what it leads to */
  const under = disk.isLink(node) ? [] : await disk.children(node);
  const holds = !disk.isLink(node) && disk.isLevel(node) && (under.length > 0 || !disk.kind(node)?.storedFiles.length);
  const sheet = await sheetOf(disk, parent, node);
  leaves(sheet, node);
  return {
    label: `Delete ${found.name}`,
    steps: [
      { do: 'remove', path: node.path },
      ...(await keptBeside(disk, node)).map(one => ({ do: 'remove' as const, path: one.from })),
      ...written(sheet),
      ...(await ownPlaceLeft(disk, parent, node)),
    ],
    answer: { message: `Deleted ${found.name}${holds ? ` and its ${under.length} items` : ''}` },
  };
}

/* An element goes to another level, or to another place in its own: before one of the elements there, or last.
   Nothing where it is there already. */
export async function move(
  disk: DiskProject,
  node: Node,
  to: Node,
  beforeId: string,
): Promise<Worked<{ message: string }> | undefined> {
  const { found, parent: from } = own(node);
  if (!from) {
    throw invalid('The project root stays where it is.');
  }
  levelOf(disk, to);
  for (let at: Node | undefined = to; at; at = at.parent) {
    if (at === node) {
      throw invalid(`${found.name} cannot be moved into itself.`);
    }
  }
  untouched(disk, ...filesOf(node));
  const there = (await disk.children(to)).filter(other => other !== node);
  const before = there.findIndex(other => other.id === beforeId);
  const at = before < 0 ? there.length : before;
  const label = `Move ${found.name} to ${to.found.name}`;
  /* its entry goes before the entry of the element it comes before, or is the last line */
  const placed = (sheet: Sheet, entry: Entry): void => {
    const next =
      before < 0 ? -1 : sheet.settings.children.findIndex(other => onDisk(other) === nth(there, at).found.disk);
    if (next < 0) {
      sheet.settings.children.push(entry);
    } else {
      sheet.settings.children.splice(next, 0, entry);
    }
  };

  if (to === from) {
    if ((await disk.children(to))[at] === node) {
      return undefined;
    }
    /* the order of a level is the order of its entries, and every element of it has one by now */
    const sheet = await sheetOf(disk, to);
    const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
    sheet.settings.children = sheet.settings.children.filter(other => other !== entry);
    placed(sheet, entry);
    return { label, steps: written(sheet), answer: { message: '' } };
  }

  /* a link is of the kind of what it leads to */
  const kind = disk.kind(node);
  if (!disk.takes(to).includes(typeOf(kind?.type ?? found.kind))) {
    throw invalid(`${to.found.name} does not take ${kind ? inSentence(kind.label) : 'an item of this kind'}.`);
  }
  /* and what is placed is what the element is: a link, where it is one, whatever it leads to */
  const holder = disk.kind(to);
  if (kind && holder && !placedIn(holder.type, disk.isLink(node) ? LINK : kind.type)) {
    throw invalid(`${inSentence(kind.label)} cannot be placed in ${inSentence(holder.label)}.`);
  }
  await nameFree(disk, to, found.name);
  const names = await disk.names(to.path);
  const disked = refusedIn(found.disk, names) ? newDiskName(found.name, suffixOf(disk, node), names) : found.disk;
  const source = await sheetOf(disk, from, node);
  leaves(source, node);
  const target = await sheetOf(disk, to);
  placed(target, entryFor(node, disked));
  return {
    label,
    steps: [
      { do: 'rename', from: node.path, to: join(to.path, disked) },
      ...(disked === found.disk ? [] : wrappedRenamed(disk, node, join(to.path, disked), disked)),
      ...(await keptMoved(disk, node, join(to.path, disked))),
      ...written(source),
      ...(await ownPlaceLeft(disk, from, node)),
      ...written(target),
    ],
    answer: { message: `Moved ${found.name} to ${to.found.name}` },
  };
}
