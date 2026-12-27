/* Adds an item to a level of the hierarchy, or takes in what is on the disk already. */
import * as text from '../text';
import { LINK, type Node, SOLUTION, leadsToOwn, readOnly, readThrough } from '../nodes';
import type { DiskProject } from '../project';
import { type Worked, invalid, sheetOf, written } from './sheets';
import { Refused } from '../../../storage/backend';
import { PLAIN_FILE, endingOf } from '../../../disk/level';
import { type NewFolderItem, toolOf as typeOf } from '../../../platform/kind';
import { inSentence, isOwnAdp, keptName } from '../../../storage/rules/names-and-paths';
import { placedIn } from '../../../loader/relations';
import { asFolder, keptAs, startedAs } from '../create';
import { newDiskName, wholeName } from '../../../disk/names';
import { join, settingsPath } from '../../../disk/errors';
import { newShortGuid } from '../../../storage/ids';
import { newFolderOf, starterOf } from '../../common/starters';
import type { Step } from '../write';
import type { Settings } from '../../../platform/adp-file';
import { SHARED_HEADER } from '../../../disk/pairs-of';
import { inherits } from '../../common/catalogue/kinds';
import { writeSettings } from '../../../disk/write-settings';
import { stampDocument } from '../../../loader/documents';
import { bytesOf } from '../../../platform/base64';
import { stat } from 'node:fs/promises';

/* an element a person changes here, refused for one that is read through a link to a branch or a tag (FR-040) */
export function own(node: Node): Node {
  const link = readThrough(node.via);
  if (link) {
    throw readOnly(link);
  }
  return node;
}
/* the level an element is, refused where it holds no items, and where what it holds is read through a link */
export function levelOf(disk: DiskProject, node: Node): Node {
  own(node);
  if (!disk.isLevel(node)) {
    throw invalid(`${node.found.name} does not hold items.`);
  }
  if (disk.isLink(node) && !leadsToOwn(node)) {
    throw readOnly(node);
  }
  return node;
}
/* refused where a level holds an element of a name already, whatever its capitals */
export async function nameFree(disk: DiskProject, level: Node, name: string, but?: Node): Promise<void> {
  const taken = (await disk.children(level)).some(
    other => other !== but && other.found.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    throw new Refused('taken', `"${name}" already exists in ${level.found.name}.`);
  }
}
/* the ending the one file of an element has by its kind */
export const suffixOf = (disk: DiskProject, node: Node): string => {
  const kind = node.found.folder ? undefined : disk.kind(node);
  /* a file with another ending of its kind keeps that one (ToolKind.also) */
  return kind ? endingOf(node.found.disk, kind) || kind.storedSuffix : '';
};

/* A new element of a kind as the last of a level: its file with what a new one starts with, or its folder with an
   .adp of its own and the files of its kind, and its entry. */
export async function add(
  disk: DiskProject,
  parent: Node,
  kindName: string,
  empty = false,
): Promise<Worked<{ itemId: string }>> {
  const kind = disk.kindNamed(kindName);
  if (!kind) {
    throw new Refused('unknown-kind', `There is no kind of item called ${kindName}.`);
  }
  levelOf(disk, parent);
  if ([SOLUTION, LINK, PLAIN_FILE].includes(typeOf(kind.type))) {
    throw invalid(`${parent.found.name} does not take ${inSentence(kind.label)}.`);
  }
  /* the system's rules hold whatever the level says it takes; what it takes is what the Toolbox offers */
  const holder = disk.kind(parent);
  if (holder && !placedIn(holder.type, kind.type)) {
    throw invalid(`${inSentence(kind.label)} cannot be placed in ${inSentence(holder.label)}.`);
  }
  const sheet = await sheetOf(disk, parent);
  const siblings = await disk.children(parent);
  const base = 'New ' + inSentence(kind.label);
  let name = base;
  for (let n = 2; siblings.some(sibling => sibling.found.name === name); n++) {
    name = `${base} ${n}`;
  }

  const folder = asFolder(kind);
  const taken = await disk.names(parent.path);
  /* a kind kept as a file of one name (package.json) has that name, once in a level */
  if (
    !folder &&
    wholeName(kind.storedSuffix) &&
    [...taken].some(one => one.toLowerCase() === kind.storedSuffix.toLowerCase())
  ) {
    throw invalid(
      `${parent.found.name} holds a ${kind.storedSuffix} already: add ${inSentence(kind.label)} in a folder of its own.`,
    );
  }
  const disked =
    !folder && wholeName(kind.storedSuffix)
      ? kind.storedSuffix
      : newDiskName(name, folder ? '' : kind.storedSuffix, taken);
  const path = join(parent.path, disked);
  const id = newShortGuid();
  /* what its tool starts a new one with, as its file keeps it: empty where the agent adds it, to fill it itself */
  const starts = folder ? '' : (starterOf(kind.name, name, empty) ?? '');
  const starter = kind.binary ? '' : keptAs(kind.name, starts);
  const steps: Step[] = [];
  if (folder) {
    /* the document of a kind that is kept as the files of a folder is the first of them, and a web page is its three */
    const started = startedAs(kind, name);
    const own: Settings = {
      header: [SHARED_HEADER],
      id,
      name,
      kind: kind.type,
      children: [],
      canvas: [],
      ...started.keys,
    };
    /* a group takes what its level takes, and a kind that names what it takes says so in its own .adp */
    if (inherits().has(kind.name) && sheet.settings.accepts) {
      own.accepts = [...sheet.settings.accepts];
    } else if (kind.takes.length) {
      own.accepts = kind.takes.flatMap(taken => disk.kindNamed(taken)?.type ?? []).map(typeOf);
    }
    const holds = newFolderOf(kind.name, name, empty);
    const files = new Map([...started.files].map(([file, starts]) => [keptName(file, disked), starts]));
    for (const [file, starts] of Object.entries(holds?.files ?? {})) {
      files.set(file, starts);
    }
    itemsInto(disk, own, '', holds?.items ?? [], files);
    steps.push({ do: 'folder', path });
    steps.push({ do: 'write', path: settingsPath(path), bytes: text.fresh(writeSettings(own)), base: null });
    const made = new Set<string>();
    for (const [file, starts] of files) {
      const parts = file.split('/').slice(0, -1);
      for (const under of parts.map((_, at) => parts.slice(0, at + 1).join('/')).filter(one => !made.has(one))) {
        made.add(under);
        steps.push({ do: 'folder', path: join(path, under) });
      }
      steps.push({ do: 'write', path: join(path, file), bytes: text.fresh(starts), base: null });
    }
    sheet.settings.children.push({ id, folder: disked });
  } else if (isOwnAdp(kind)) {
    /* one new file that says what it is, and one new line that names it */
    const own = stampDocument(starter, { id, name, kind: kind.type });
    steps.push({ do: 'write', path, bytes: text.fresh(own), base: null });
    sheet.settings.children.push({ id, file: disked });
  } else {
    steps.push({ do: 'write', path, bytes: kind.binary ? bytesOf(starts) : text.fresh(starter), base: null });
    sheet.settings.children.push({ id, file: disked, name, kind: kind.type });
  }
  steps.push(...written(sheet));
  return { label: `Add ${name}`, steps, answer: { itemId: id } };
}

/* The items a new folder starts with, entered in the .adp of their level and written among its files by their paths from
   the new folder. One whose kind the project does not have is a file alone, or a plain folder. */
function itemsInto(
  disk: DiskProject,
  level: Settings,
  under: string,
  items: readonly NewFolderItem[],
  files: Map<string, string>,
): void {
  for (const item of items) {
    const kind = disk.kindNamed(item.kind);
    const path = join(under, item.disk);
    const id = newShortGuid();
    if (item.text !== undefined) {
      files.set(path, kind ? keptAs(kind.name, item.text) : item.text);
      if (kind) {
        level.children.push({ id, file: item.disk, name: item.name, kind: kind.type });
      }
      continue;
    }
    const own: Settings = {
      header: [SHARED_HEADER],
      id,
      name: item.name,
      kind: kind?.type ?? '',
      children: [],
      canvas: [],
      ...(level.accepts ? { accepts: [...level.accepts] } : {}),
    };
    itemsInto(disk, own, path, item.items ?? [], files);
    if (kind) {
      files.set(settingsPath(path), writeSettings(own));
      level.children.push({ id, folder: item.disk });
    }
  }
}

/* A plain folder of a level made into an element of a kind that adds nothing to its folder but holds items, as a
   group: its .adp is written in it, it keeps its name and its files, and its level gets its entry. What is in the
   folder is read as the elements and files of the new level from then on. */
export async function convert(
  disk: DiskProject,
  parent: Node,
  kindName: string,
  folder: string,
): Promise<Worked<{ itemId: string }>> {
  const kind = disk.kindNamed(kindName);
  if (!kind) {
    throw new Refused('unknown-kind', `There is no kind of item called ${kindName}.`);
  }
  levelOf(disk, parent);
  if (!inherits().has(kind.name)) {
    throw invalid(`A folder cannot be converted to ${inSentence(kind.label)}.`);
  }
  const holder = disk.kind(parent);
  if (holder && !placedIn(holder.type, kind.type)) {
    throw invalid(`${inSentence(kind.label)} cannot be placed in ${inSentence(holder.label)}.`);
  }
  if (!folder || /[\\/]/.test(folder) || folder === '.' || folder === '..') {
    throw invalid(`"${folder}" is not a folder of ${parent.found.name}.`);
  }
  const path = join(parent.path, folder);
  disk.writable(path);
  const found = await stat(await disk.absolute(path)).catch(() => null);
  if (!found?.isDirectory()) {
    throw invalid(`${parent.found.name} has no folder "${folder}".`);
  }
  const own = await stat(await disk.absolute(settingsPath(path))).catch(() => null);
  if (own || (await disk.children(parent)).some(child => child.found.disk === folder)) {
    throw invalid(`"${folder}" is ${inSentence(kind.label)} or another element already.`);
  }
  await nameFree(disk, parent, folder);
  const sheet = await sheetOf(disk, parent);
  const id = newShortGuid();
  const settings: Settings = {
    header: [SHARED_HEADER],
    id,
    name: folder,
    kind: kind.type,
    children: [],
    canvas: [],
  };
  if (sheet.settings.accepts) {
    settings.accepts = [...sheet.settings.accepts];
  }
  sheet.settings.children.push({ id, folder });
  return {
    label: `Convert ${folder} to ${inSentence(kind.label)}`,
    steps: [
      { do: 'write', path: settingsPath(path), bytes: text.fresh(writeSettings(settings)), base: null },
      ...written(sheet),
    ],
    answer: { itemId: id },
  };
}

/* A plain file of a level made into an element of a kind that adopts files, as a Spec Kit: the file stays as it is,
   and its level gets an entry that names it, with the file's name without the kind's ending as the element's. */
export async function adopt(
  disk: DiskProject,
  parent: Node,
  kindName: string,
  file: string,
): Promise<Worked<{ itemId: string }>> {
  const kind = disk.kindNamed(kindName);
  if (!kind) {
    throw new Refused('unknown-kind', `There is no kind of item called ${kindName}.`);
  }
  levelOf(disk, parent);
  if (!kind.adopts || !kind.storedSuffix) {
    throw invalid(`A file cannot be added as ${inSentence(kind.label)}.`);
  }
  const holder = disk.kind(parent);
  if (holder && !placedIn(holder.type, kind.type)) {
    throw invalid(`${inSentence(kind.label)} cannot be placed in ${inSentence(holder.label)}.`);
  }
  const whole = wholeName(kind.storedSuffix);
  const ending = whole ? '' : endingOf(file, kind);
  if (!file || /[\\/]/.test(file) || (whole ? file !== kind.storedSuffix : !ending)) {
    throw invalid(
      `"${file}" is no file of ${inSentence(kind.label)}: its name ${whole ? 'is' : 'ends in'} ${[kind.storedSuffix, ...kind.alsoSuffixes].join(' or ')}.`,
    );
  }
  const path = join(parent.path, file);
  disk.writable(path);
  const found = await stat(await disk.absolute(path)).catch(() => null);
  if (!found?.isFile()) {
    throw invalid(`${parent.found.name} has no file "${file}".`);
  }
  /* a file nobody entered that is an element by another kind's ending alone, as a plans.speckit.yaml is a YAML file
     of a level that takes no Spec Kit, is still a file to add: its entry is the one written here */
  const byEnding = (await disk.children(parent)).find(child => child.found.disk === file && !child.found.entered);
  const sheet = await sheetOf(disk, parent, byEnding);
  if (sheet.settings.children.some(entry => 'file' in entry && entry.file === file)) {
    throw invalid(`"${file}" is an element already.`);
  }
  /* a file of one name (package.json) is named after the folder it is in */
  const name = whole ? parent.found.name : file.slice(0, -ending.length);
  await nameFree(disk, parent, name);
  const id = newShortGuid();
  sheet.settings.children.push({ id, file, name, kind: kind.type });
  return { label: `Add ${name} as ${inSentence(kind.label)}`, steps: written(sheet), answer: { itemId: id } };
}
