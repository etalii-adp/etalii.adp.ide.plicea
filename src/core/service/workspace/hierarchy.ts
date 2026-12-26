/* What a command on the hierarchy writes (research R7, R10; FR-009, FR-017, FR-019, FR-021): the file or folder of an
   element and the .adp of its level together, worked out as the steps of one change (write.ts) before anything is
   touched.

   - An element keeps its id through a rename and a move, and its file or folder is renamed, never copied: git sees one
     rename.
   - A file that is an .adp of its own (a knowledge table) says its id, name, kind, icon and the colour of its icon
     itself, as a folder does in its .adp: its entry names its file and nothing else, and a rename, an icon and a
     colour are written in the file.
   - A new entry is the last line of its list, and no other line is rewritten.
   - An .adp is written only where the command changes what it holds. The elements of that level nobody entered are
     entered with it then, each under the id it goes by and in the place it shows at, so a window that shows one keeps
     it. Entering alone is no change: no .adp is written only to enter an element (FR-012).
   - A file an error touches is not written, moved or removed (FR-025).

   Nothing here changes a file: what is worked out is carried out as a whole or not at all. */
import { stat } from 'node:fs/promises';
import { readBytes } from '../../files';
import { Refused } from '../../storage/backend';
import { inherits } from '../common/catalogue/kinds';
import { newFolderOf, starterOf } from '../common/starters';
import { disables, join, settingsPath, userSettingsPath } from '../../disk/errors';
import { endingOf, PLAIN_FILE } from '../../disk/level';
import { newDiskName, refusedIn, wholeName } from '../../disk/names';
import { readSettings, readUserSettings, SHARED_HEADER, writeSettings, writeUserSettings } from '../../disk/settings';
import { isFlow, isPlace, type Entry, type Settings } from '../../platform/adp-file';
import { readDocument, stampDocument } from '../../loader/documents';
import { newShortGuid } from '../../storage/ids';
import {
  inSentence,
  isOwnAdp,
  keptName,
  keptNames,
  PREVIEW_FILE,
  SETTINGS_FILE,
  slug,
  USER_SETTINGS_FILE,
} from '../../storage/rules';
import { iconColours } from '../../symbols';
import { entryKeysOf, entryValueFault } from '../common/catalogue/entry-keys';
import { placedIn } from '../../loader/relations';
import { asFolder, keptAs, startedAs } from './create';
import { rootOf, NotFollowed, OWN } from './links';
import { keptOf, type DiskProject } from './project';
import { leadsToOwn, levelPath, LINK, readOnly, readThrough, SOLUTION, toolsAdded, type Node } from './nodes';
import * as text from './text';
import type { Step } from './write';
import { bytesOf } from '../../platform/base64';
import { toolOf as typeOf, type NewFolderItem } from '../../platform/kind';
import { LINK as LINK_KIND, SYSTEM_TYPES } from '../../loader/system';
import { present } from '../../platform/present';
import { userTools } from '../../loader/set';
import { drop } from '../../platform/drop';

/* a command as it was worked out: what it is called, its steps, and what the call answers once they are carried out */
export interface Worked<Answer> {
  label: string;
  steps: Step[];
  answer: Answer;
}

/* the .adp of a folder as it is on disk, and what it holds, which a command changes */
export interface Sheet {
  node: Node;
  path: string;
  bytes: Uint8Array;
  /* its text as a program writes what it held when it was read, with every element of the level entered */
  before: string;
  settings: Settings;
}

const onDisk = (entry: Entry): string => entry.folder ?? entry.file ?? '';
const invalid = (why: string): Refused => new Refused('invalid', why);

/* refused where an error touches one of the files a command would change */
export function untouched(disk: DiskProject, ...paths: string[]): void {
  const errors = disk.errors();
  for (const path of paths) {
    const error = disables(errors, path);
    if (error) {
      throw new Refused('disabled', error.message);
    }
  }
}
/* the files an element is: its file, or its folder with the .adp of its own */
const filesOf = (node: Node): string[] =>
  !node.parent ? [settingsPath('')] : node.found.own ? [node.path, settingsPath(node.path)] : [node.path];

/* The bytes of a file of a project, or nothing where it cannot be read. */
export async function bytesAt(disk: DiskProject, path: string): Promise<Uint8Array | null> {
  try {
    return await readBytes(await disk.absolute(path));
  } catch (error) {
    if (error instanceof Refused) {
      throw error;
    }
    return null;
  }
}
/* The id an element is entered under: the one its files give it. A file nobody entered has the one made from its path.
   Where another element carries that one already, as a file that was entered from this path and moved since, the file
   goes by another for as long as nobody entered it, and is entered under a new one: no id is written twice. */
const idEntered = ({ id, found }: Node): string =>
  id !== found.id && !found.entered && !found.folder ? newShortGuid() : found.id;
/* how an element is entered in the .adp of its level: a folder by its name on disk, a file with its name and kind,
   and a file that is an .adp of its own by its name on disk */
function entryFor(node: Node, disk = node.found.disk): Entry {
  const { found } = node;
  const id = idEntered(node);
  if (found.folder) {
    return { id, folder: disk };
  }
  if (found.adp) {
    return { id, file: disk };
  }
  const entry: Entry = { id, file: disk, name: found.name, kind: found.kind };
  if (found.icon) {
    entry.icon = found.icon;
  }
  if (found.colour) {
    entry.colour = found.colour;
  }
  if (found.tools?.length) {
    entry.tools = [...found.tools];
  }
  if (found.keys && Object.keys(found.keys).length) {
    entry.keys = { ...found.keys };
  }
  return entry;
}
const entryOf = (sheet: Sheet, node: Node): Entry | undefined =>
  sheet.settings.children.find(entry => onDisk(entry) === node.found.disk);
/* The .adp of a folder element, read from disk for a command. The elements of its level nobody entered are entered
   after the others, in the order they show in; one the command takes out of the level is not. Of a link that is read
   as it is checked out it is the .adp of the folder the link leads to. */
export function sheetOf(disk: DiskProject, node: Node, leaving?: Node): Promise<Sheet> {
  return sheetAt(disk, node, levelPath(node), leaving);
}
/* The .adp a folder element says its own name, icon and colour in, which of a link is that of the link itself. */
const ownSheetOf = (disk: DiskProject, node: Node): Promise<Sheet> => sheetAt(disk, node, settingsPath(node.path));
async function sheetAt(disk: DiskProject, node: Node, path: string, leaving?: Node): Promise<Sheet> {
  untouched(disk, path);
  const bytes = await bytesAt(disk, path);
  if (!bytes) {
    throw new Refused('gone', `${path} is no longer there.`);
  }
  const read = readSettings(Buffer.from(bytes).toString('utf8'));
  if ('error' in read) {
    throw new Refused('disabled', `${path} cannot be read. ${read.error}`);
  }
  const sheet: Sheet = { node, path, bytes, before: '', settings: read.settings };
  /* a link itself enters nothing: what is under it is entered where it leads */
  if (!disk.isLink(node) || path !== settingsPath(node.path)) {
    for (const child of await disk.children(node)) {
      if (child !== leaving && !entryOf(sheet, child)) {
        sheet.settings.children.push(entryFor(child));
      }
    }
  }
  sheet.before = writeSettings(sheet.settings);
  return sheet;
}
/* The step that writes a file that is an .adp of its own with what identifies it as it is now. The file is written
   at another path where the command renames it. Refused where the file cannot be read: nothing writes over what was
   not read whole. */
async function stamped(
  disk: DiskProject,
  node: Node,
  now: { name?: string; icon?: string; colour?: string },
  at = node.path,
): Promise<Step[]> {
  const bytes = await bytesAt(disk, node.path);
  if (!bytes) {
    throw new Refused('gone', `${node.path} is no longer there.`);
  }
  const kept = text.read(bytes, node.path);
  if ('notText' in kept) {
    throw new Refused('disabled', `${node.path} cannot be read. ${kept.notText}`);
  }
  const read = readDocument(kept.text);
  if ('error' in read) {
    throw new Refused('disabled', `${node.path} cannot be read. ${read.error}`);
  }
  const { identity } = read;
  const icon = 'icon' in now ? now.icon : identity.icon;
  const colour = 'colour' in now ? now.colour : identity.colour;
  const written = stampDocument(kept.text, {
    id: identity.id,
    name: now.name ?? identity.name,
    kind: identity.kind,
    icon,
    colour,
  });
  if (written === kept.text) {
    return [];
  }
  return [{ do: 'write', path: at, bytes: text.saved(bytes, written, node.path), base: text.versionOf(bytes) }];
}
/* takes an element out of the .adp of its level: its entry, its place on the canvas, the arrows it is at an end of,
   and the note it shows as */
function leaves(sheet: Sheet, node: Node): void {
  const { settings } = sheet;
  settings.children = settings.children.filter(entry => onDisk(entry) !== node.found.disk);
  settings.canvas = settings.canvas.filter(line =>
    isPlace(line)
      ? line.place !== node.id
      : isFlow(line)
        ? line.from !== node.id && line.to !== node.id
        : line.of !== node.id,
  );
}
/* The step that writes an .adp, where the command changed what it holds: none where it did not. The file is written
   at another path where the command renames its folder. */
export function written(sheet: Sheet, at = sheet.path): Step[] {
  const now = writeSettings(sheet.settings);
  if (now === sheet.before) {
    return [];
  }
  return [{ do: 'write', path: at, bytes: text.saved(sheet.bytes, now), base: text.versionOf(sheet.bytes) }];
}
/* the step that takes the place a person gave an element for themselves out of the .user.adp of its level */
async function ownPlaceLeft(disk: DiskProject, level: Node, node: Node): Promise<Step[]> {
  const path = userSettingsPath(level.path);
  const bytes = await bytesAt(disk, path);
  if (!bytes) {
    return [];
  }
  const read = readUserSettings(Buffer.from(bytes).toString('utf8'));
  if ('error' in read || !read.settings.canvas.some(place => place.place === node.id)) {
    return [];
  }
  untouched(disk, path);
  const canvas = read.settings.canvas.filter(place => place.place !== node.id);
  return [
    {
      do: 'write',
      path,
      bytes: text.saved(bytes, writeUserSettings({ ...read.settings, canvas })),
      base: text.versionOf(bytes),
    },
  ];
}
/* an element a person changes here, refused for one that is read through a link to a branch or a tag (FR-040) */
function own(node: Node): Node {
  const link = readThrough(node.via);
  if (link) {
    throw readOnly(link);
  }
  return node;
}
/* the level an element is, refused where it holds no items, and where what it holds is read through a link */
function levelOf(disk: DiskProject, node: Node): Node {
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
async function nameFree(disk: DiskProject, level: Node, name: string, but?: Node): Promise<void> {
  const taken = (await disk.children(level)).some(
    other => other !== but && other.found.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) {
    throw new Refused('taken', `"${name}" already exists in ${level.found.name}.`);
  }
}
/* the ending the one file of an element has by its kind */
const suffixOf = (disk: DiskProject, node: Node): string => {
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

/* a name as it was typed, refused where it is none an element has */
function named(given: string): string {
  const name = given.trim();
  if (!name) {
    throw invalid('A name is required.');
  }
  if (/[\\/:*?"<>|]/.test(name)) {
    throw invalid('A name cannot contain \\ / : * ? " < > |');
  }
  return name;
}

/* Another name for an element (Peter, 2026-12-15): the name its .adp keeps, in its entry, in the .adp of its own folder
   or in the file that is an .adp of its own, and its file or folder keeps the name it has on disk; Rename File gives
   that another (renameFile). An element that was just made and is named for the first time (first) takes a name on
   disk made from its new name too, and a new document that is still what its kind starts one with starts with it.
   A folder that says its name nowhere but in its name on disk is renamed on disk all the same. Nothing where the name
   is the one it has. */
export async function rename(
  disk: DiskProject,
  node: Node,
  given: string,
  first = false,
): Promise<Worked<Record<string, never>> | undefined> {
  const name = named(given);
  const { found, parent } = own(node);
  untouched(disk, ...filesOf(node));
  if (parent) {
    await nameFree(disk, parent, name, node);
  }
  if (name === found.name) {
    return undefined;
  }
  const kept = found.own || found.adp || !found.folder;

  let disked = found.disk;
  /* in a project whose folders other things name, a name is changed and its file or folder stays where it is */
  if (parent && !disk.as.managed && (first || !kept)) {
    const suffix = suffixOf(disk, node);
    const others = (await disk.names(parent.path)).filter(other => other !== found.disk);
    if (found.disk === slug(found.name) + suffix) {
      disked = newDiskName(name, suffix, others);
    } else if (found.disk === found.name + suffix) {
      /* its name on disk is its name as it is written: the new one has to be a name a folder can hold */
      disked = name + suffix;
      const refused = refusedIn(disked, others);
      if (refused) {
        throw invalid(refused);
      }
    }
  }
  const path = parent ? join(parent.path, disked) : '';
  const steps: Step[] = [];
  if (disked !== found.disk) {
    steps.push({ do: 'rename', from: node.path, to: path }, ...wrappedRenamed(disk, node, path, disked));
  }
  if (found.own) {
    /* a folder says its name in its own .adp */
    const own = await ownSheetOf(disk, node);
    own.settings.name = name;
    steps.push(...written(own, settingsPath(path)));
    if (first) {
      steps.push(...(await restartedFolder(disk, node, found.name, name, path)));
    }
  }
  /* and so does a file that is an .adp of its own */
  if (found.adp) {
    steps.push(...(await stamped(disk, node, { name }, path)));
  } else if (first && !found.own && !found.folder) {
    steps.push(...(await restarted(disk, node, found.name, name, path)));
  }
  if (parent) {
    const sheet = await sheetOf(disk, parent);
    const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
    if (found.folder) {
      entry.folder = disked;
    } else if (found.adp) {
      entry.file = disked;
    } else {
      [entry.name, entry.file] = [name, disked];
    }
    steps.push(...written(sheet));
  }
  return { label: `Rename ${found.name} to ${name}`, steps, answer: {} };
}

/* the files a folder that was renamed holds and is kept as, where they are named after it (a .NET project's project
   file): renamed with it, so that it is still kept as them */
function wrappedRenamed(disk: DiskProject, node: Node, path: string, now: string): Step[] {
  /* what a link leads to keeps its files' names, whatever the link is called */
  const files = node.found.folder && !disk.isLink(node) ? (disk.kind(node)?.storedFiles ?? []) : [];
  return files
    .filter(file => file.startsWith('*'))
    .map(file => ({
      do: 'rename' as const,
      from: join(path, keptName(file, node.found.disk)),
      to: join(path, keptName(file, now)),
    }));
}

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

/* A new document that is still what its kind starts one with, as a Markdown document's heading of its name, starts
   with its new name: it was given the name it was made with only until it was named. */
async function restarted(disk: DiskProject, node: Node, was: string, name: string, path: string): Promise<Step[]> {
  const kind = disk.kind(node);
  if (!kind || kind.binary || starterOf(kind.name, was) === undefined) {
    return [];
  }
  const bytes = await bytesAt(disk, node.path);
  if (!bytes) {
    return [];
  }
  /* the example a person starts with, or the empty one the agent starts with */
  const now = Buffer.from(bytes).toString('utf8');
  const empty = [false, true].find(each => now === keptAs(kind.name, starterOf(kind.name, was, each) ?? ''));
  if (empty === undefined) {
    return [];
  }
  const after = keptAs(kind.name, starterOf(kind.name, name, empty) ?? '');
  return [{ do: 'write', path, bytes: text.saved(bytes, after, path), base: text.versionOf(bytes) }];
}

/* the files of a new folder that name it and are still what it started with, with its new name, likewise */
async function restartedFolder(
  disk: DiskProject,
  node: Node,
  was: string,
  name: string,
  path: string,
): Promise<Step[]> {
  const kind = disk.kind(node)?.name ?? '';
  const before = newFolderOf(kind, was)?.files ?? {};
  const steps: Step[] = [];
  for (const [file, after] of Object.entries(newFolderOf(kind, name)?.files ?? {})) {
    const starts = before[file];
    const bytes = starts === undefined || starts === after ? undefined : await bytesAt(disk, join(node.path, file));
    if (bytes && Buffer.from(bytes).toString('utf8') === starts) {
      const at = join(path, file);
      steps.push({ do: 'write', path: at, bytes: text.saved(bytes, after, at), base: text.versionOf(bytes) });
    }
  }
  return steps;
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
    const next = before < 0 ? -1 : sheet.settings.children.findIndex(other => onDisk(other) === there[at].found.disk);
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

/* The icon of an element: a folder's in its own .adp, a file's in its entry, and that of a file that is an .adp of
   its own in that file. Without one it has the icon of its kind again. */
export async function setIcon(disk: DiskProject, node: Node, icon: string): Promise<Worked<{ message: string }>> {
  const { found, parent } = own(node);
  untouched(disk, ...filesOf(node));
  const label = `Change the icon of ${found.name}`;
  if (found.own || !parent) {
    const sheet = await ownSheetOf(disk, node);
    if (icon) {
      sheet.settings.icon = icon;
    } else {
      delete sheet.settings.icon;
    }
    return { label, steps: written(sheet), answer: { message: `Icon saved in ${sheet.path}` } };
  }
  if (found.adp) {
    return {
      label,
      steps: await stamped(disk, node, { icon }),
      answer: { message: `Icon saved in ${node.path}` },
    };
  }
  const sheet = await sheetOf(disk, parent);
  const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
  if (icon) {
    entry.icon = icon;
  } else {
    delete entry.icon;
  }
  return { label, steps: written(sheet), answer: { message: `Icon saved in ${sheet.path}` } };
}

/* The colour the icon of an element is drawn in, kept where its icon is: a folder's in its own .adp, a file's in its
   entry, and that of a file that is an .adp of its own in that file. Without one its icon has the colour of its kind
   again. */
export async function setColour(disk: DiskProject, node: Node, colour: string): Promise<Worked<{ message: string }>> {
  if (colour && !iconColours().includes(colour)) {
    throw invalid(`An icon cannot be ${colour}. It is one of ${iconColours().join(', ')}.`);
  }
  const { found, parent } = own(node);
  untouched(disk, ...filesOf(node));
  const label = `Change the colour of ${found.name}`;
  if (found.own || !parent) {
    const sheet = await ownSheetOf(disk, node);
    if (colour) {
      sheet.settings.colour = colour;
    } else {
      delete sheet.settings.colour;
    }
    return { label, steps: written(sheet), answer: { message: `Colour saved in ${sheet.path}` } };
  }
  if (found.adp) {
    return {
      label,
      steps: await stamped(disk, node, { colour }),
      answer: { message: `Colour saved in ${node.path}` },
    };
  }
  const sheet = await sheetOf(disk, parent);
  const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
  if (colour) {
    entry.colour = colour;
  } else {
    delete entry.colour;
  }
  return { label, steps: written(sheet), answer: { message: `Colour saved in ${sheet.path}` } };
}

/* The tools added to an element, as the .NET XUnit Tests to a solution (Peter, 2026-12-20): the ways they add to its
   kind show on it alone. Kept where its colour is: a folder's in its own .adp, a file's in its entry. A file that is an
   .adp of its own takes none. One step of the level's Undo, as every change of an .adp is. */
export async function setTools(
  disk: DiskProject,
  node: Node,
  tools: readonly string[],
): Promise<Worked<{ message: string }>> {
  const named = [...new Set(tools)];
  const wrong = named.find(tool => !/^[a-z]+\/[a-z0-9]+(-[a-z0-9]+)*$/.test(tool));
  if (wrong !== undefined) {
    throw invalid(`"${wrong}" is no tool: a tool is named as adp/its-folder.`);
  }
  const { found, parent } = own(node);
  untouched(disk, ...filesOf(node));
  const label = `Change the tools of ${found.name}`;
  if (found.own || !parent) {
    const sheet = await sheetOf(disk, node);
    if (named.length) {
      sheet.settings.tools = named;
    } else {
      delete sheet.settings.tools;
    }
    return { label, steps: written(sheet), answer: { message: `Tools saved in ${sheet.path}` } };
  }
  if (found.adp) {
    throw invalid(`${found.name} keeps itself in an .adp of its own, which takes no tools.`);
  }
  const sheet = await sheetOf(disk, parent);
  const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
  if (named.length) {
    entry.tools = named;
  } else {
    delete entry.tools;
  }
  return { label, steps: written(sheet), answer: { message: `Tools saved in ${sheet.path}` } };
}

/* A key the kind of a file element lets its entry carry (etalii.adp spec 117, FR-016, contracts/adp-entry.md), as the
   version of NVG a NATO Vector Graphics file is read as: kept in the entry of the element in the .adp of its level,
   and taken out where it is set to nothing. A key its kind does not name, or a value its kind does not allow, is
   refused. One step of the level's Undo, as every change of an .adp is. */
export async function setEntryKey(
  disk: DiskProject,
  node: Node,
  key: string,
  value: string,
): Promise<Worked<{ message: string }>> {
  const { found, parent } = own(node);
  const named = entryKeysOf(found.kind).find(one => one.key === key);
  if (!named) {
    throw invalid(`${found.name} is of a kind whose entry keeps no ${key}.`);
  }
  const fault = value ? entryValueFault(named.schema, value) : undefined;
  if (fault) {
    throw invalid(`The ${key} of ${found.name} ${fault}.`);
  }
  if (found.folder || found.adp || !parent) {
    throw invalid(`${found.name} is not a file entered in its level, which alone keeps a ${key}.`);
  }
  untouched(disk, ...filesOf(node));
  const sheet = await sheetOf(disk, parent);
  const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
  const keys = { ...entry.keys };
  if (value) {
    keys[key] = value;
  } else {
    drop(keys, key);
  }
  if (Object.keys(keys).length) {
    entry.keys = keys;
  } else {
    delete entry.keys;
  }
  return {
    label: `Change the ${key} of ${found.name}`,
    steps: written(sheet),
    answer: { message: `${key} saved in ${sheet.path}` },
  };
}

/* What a level accepts (etalii.adp spec 110, FR-015 to FR-019): the kinds a person may add to it, by their names, kept
   as their types in the level's own .adp. A type it accepted that no tool here knows any more stays as it was (the
   tool may come back), and so does a system kind it accepted. Rules of the system tools are not the person's to change, so those kinds are refused here. */
export async function setAccepts(
  disk: DiskProject,
  node: Node,
  names: readonly string[],
): Promise<Worked<{ message: string }>> {
  levelOf(disk, node);
  untouched(disk, ...filesOf(node));
  const types = names.map(name => {
    const kind = disk.kindNamed(name);
    if (!kind) {
      throw new Refused('unknown-kind', `There is no kind of item called ${name}.`);
    }
    if (SYSTEM_TYPES.has(typeOf(kind.type))) {
      throw invalid(`What ${inSentence(kind.label)} is placed in is a rule of the system, not a choice.`);
    }
    return typeOf(kind.type);
  });
  const sheet = await sheetOf(disk, node);
  /* what is not the person's to choose stays as it was: a system kind, and one no tool here knows */
  const kept = (sheet.settings.accepts ?? []).filter(type => !disk.kindOfType(type) || SYSTEM_TYPES.has(typeOf(type)));
  sheet.settings.accepts = [...new Set([...kept, ...types])];
  return {
    label: `Change what ${node.found.name} accepts`,
    steps: written(sheet),
    answer: { message: `Accepted tools saved in ${sheet.path}` },
  };
}

/* A link as the last of a level (project-format.md, section 8): a folder with an .adp of the kind of a link, which
   names the repository, the branch or the tag it follows, and the root folder in it. It is followed before anything
   is written, so a link that leads nowhere is refused in the words that say why, and is never made. */
export async function link(
  disk: DiskProject,
  parent: Node,
  given: { repository: string; ref: string; root: string; name: string },
): Promise<Worked<{ itemId: string; message: string }>> {
  if (disk.isLink(parent) && !leadsToOwn(parent)) {
    throw invalid(`A repository cannot be linked into ${parent.found.name}.`);
  }
  levelOf(disk, parent);
  const kind = disk.kindNamed(LINK_KIND);
  if (!kind) {
    throw new Refused('unknown-kind', 'There is no kind of item called link.');
  }
  const repository = given.repository.trim();
  if (!repository) {
    throw invalid(`Name the repository, or ${OWN} for the one this project is in.`);
  }
  const to: Settings['link'] = { repository };
  if (given.ref.trim()) {
    to.ref = given.ref.trim();
  }
  try {
    if (rootOf(given.root.trim())) {
      to.root = given.root.trim();
    }
  } catch (error) {
    throw error instanceof NotFollowed ? invalid(error.message) : error;
  }
  /* it is made of what can be followed; with no name of its own it is called as the project it leads to is */
  const led = await disk.leads(to, leadsToOwn(parent) ? parent : parent.via);
  const name = named(given.name || led.name);
  await nameFree(disk, parent, name);

  const sheet = await sheetOf(disk, parent);
  const disked = newDiskName(name, '', await disk.names(parent.path));
  const path = join(parent.path, disked);
  const id = newShortGuid();
  const made: Settings = { header: [SHARED_HEADER], id, name, kind: kind.type, link: to, children: [], canvas: [] };
  sheet.settings.children.push({ id, folder: disked });
  return {
    label: `Link ${name}`,
    steps: [
      { do: 'folder', path },
      { do: 'write', path: settingsPath(path), bytes: text.fresh(writeSettings(made)), base: null },
      ...written(sheet),
    ],
    answer: { itemId: id, message: `${name} is linked. Its items continue the hierarchy here.` },
  };
}

/* Another branch or tag for a link to follow: written in the link's own file, once the link was followed there. */
export async function setRef(
  disk: DiskProject,
  node: Node,
  given: string,
): Promise<Worked<{ message: string }> | undefined> {
  const { found } = own(node);
  const ref = given.trim();
  const now = disk.isLink(node) ? found.own?.link : undefined;
  if (!now) {
    throw invalid(`${found.name} is not a linked repository.`);
  }
  if ((now.ref ?? '') === ref) {
    return undefined;
  }
  untouched(disk, ...filesOf(node));
  const to = { ...now };
  if (ref) {
    to.ref = ref;
  } else {
    delete to.ref;
  }
  await disk.leads(to, node.via);
  const sheet = await ownSheetOf(disk, node);
  sheet.settings.link = to;
  return {
    label: ref ? `Let ${found.name} follow ${ref}` : `Read ${found.name} as it is checked out`,
    steps: written(sheet),
    answer: { message: ref ? `${found.name} now follows ${ref}` : `${found.name} is now read as it is checked out` },
  };
}
