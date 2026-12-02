/* What a command on the hierarchy writes (research R7, R10; FR-009, FR-017, FR-019, FR-021): the file or folder of an
   element and the .adp of its level together, worked out as the steps of one change (write.ts) before anything is
   touched.

   - An element keeps its id through a rename and a move, and its file or folder is renamed, never copied: git sees one
     rename.
   - A new entry is the last line of its list, and no other line is rewritten.
   - An .adp is written only where the command changes what it holds. The elements of that level nobody entered are
     entered with it then, each under the id it goes by and in the place it shows at, so a window that shows one keeps
     it. Entering alone is no change: no .adp is written only to enter an element (FR-012).
   - A file an error touches is not written, moved or removed (FR-025).

   Nothing here changes a file: what is worked out is carried out as a whole or not at all. */
import { readFile } from 'node:fs/promises';
import { Refused } from '../src/storage/backend';
import { starterOf } from '../src/storage/backends/common/server/starters';
import { disables, join, settingsPath, userSettingsPath } from '../src/storage/disk/errors';
import { PLAIN_FILE } from '../src/storage/disk/level';
import { newDiskName, refusedIn } from '../src/storage/disk/names';
import {
  isFlow,
  isPlace,
  readSettings,
  readUserSettings,
  SHARED_HEADER,
  writeSettings,
  writeUserSettings,
  type Entry,
  type Settings,
} from '../src/storage/disk/settings';
import { newShortGuid } from '../src/storage/ids';
import { inSentence, slug } from '../src/storage/rules';
import { asFolder, keptAs } from './create';
import { LINK, SOLUTION, type DiskProject, type Node } from './project';
import * as text from './text';
import type { Step } from './write';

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

const typeOf = (kind: string): string => kind.replace(/@.*$/, '');
const onDisk = (entry: Entry): string => entry.folder ?? entry.file ?? '';
const invalid = (why: string): Refused => new Refused('invalid', why);

/* refused where an error touches one of the files a command would change */
export function untouched(disk: DiskProject, ...paths: string[]): void {
  const errors = disk.errors();
  for (const path of paths) {
    const error = disables(errors, path);
    if (error) throw new Refused('disabled', error.message);
  }
}
/* the files an element is: its file, or its folder with the .adp of its own */
const filesOf = (node: Node): string[] =>
  !node.parent ? [settingsPath('')] : node.found.own ? [node.path, settingsPath(node.path)] : [node.path];

export async function bytesAt(disk: DiskProject, path: string): Promise<Uint8Array | null> {
  try {
    return await readFile(await disk.absolute(path));
  } catch (error) {
    if (error instanceof Refused) throw error;
    return null;
  }
}
/* The id an element is entered under: the one its files give it. A file nobody entered has the one made from its path.
   Where another element carries that one already, as a file that was entered from this path and moved since, the file
   goes by another for as long as nobody entered it, and is entered under a new one: no id is written twice. */
const idEntered = ({ id, found }: Node): string =>
  id !== found.id && !found.entered && !found.folder ? newShortGuid() : found.id;
/* how an element is entered in the .adp of its level: a folder by its name on disk, a file with its name and kind */
function entryFor(node: Node, disk = node.found.disk): Entry {
  const { found } = node;
  const id = idEntered(node);
  if (found.folder) return { id, folder: disk };
  const entry: Entry = { id, file: disk, name: found.name, kind: found.kind };
  if (found.icon) entry.icon = found.icon;
  return entry;
}
const entryOf = (sheet: Sheet, node: Node): Entry | undefined =>
  sheet.settings.children.find(entry => onDisk(entry) === node.found.disk);
/* The .adp of a folder element, read from disk for a command. The elements of its level nobody entered are entered
   after the others, in the order they show in; one the command takes out of the level is not. */
export async function sheetOf(disk: DiskProject, node: Node, leaving?: Node): Promise<Sheet> {
  const path = settingsPath(node.path);
  untouched(disk, path);
  const bytes = await bytesAt(disk, path);
  if (!bytes) throw new Refused('gone', `${path} is no longer there.`);
  const read = readSettings(Buffer.from(bytes).toString('utf8'));
  if ('error' in read) throw new Refused('disabled', `${path} cannot be read. ${read.error}`);
  const sheet: Sheet = { node, path, bytes, before: '', settings: read.settings };
  for (const child of await disk.children(node))
    if (child !== leaving && !entryOf(sheet, child)) sheet.settings.children.push(entryFor(child));
  sheet.before = writeSettings(sheet.settings);
  return sheet;
}
/* takes an element out of the .adp of its level: its entry, its place on the canvas, and the arrows it is at an end
   of */
function leaves(sheet: Sheet, node: Node): void {
  const { settings } = sheet;
  settings.children = settings.children.filter(entry => onDisk(entry) !== node.found.disk);
  settings.canvas = settings.canvas.filter(line =>
    isPlace(line) ? line.place !== node.id : isFlow(line) ? line.from !== node.id && line.to !== node.id : true,
  );
}
/* The step that writes an .adp, where the command changed what it holds: none where it did not. The file is written
   at another path where the command renames its folder. */
export function written(sheet: Sheet, at = sheet.path): Step[] {
  const now = writeSettings(sheet.settings);
  if (now === sheet.before) return [];
  return [{ do: 'write', path: at, bytes: text.saved(sheet.bytes, now), base: text.versionOf(sheet.bytes) }];
}
/* the step that takes the place a person gave an element for themselves out of the .user.adp of its level */
async function ownPlaceLeft(disk: DiskProject, level: Node, node: Node): Promise<Step[]> {
  const path = userSettingsPath(level.path);
  const bytes = await bytesAt(disk, path);
  if (!bytes) return [];
  const read = readUserSettings(Buffer.from(bytes).toString('utf8'));
  if ('error' in read || !read.settings.canvas.some(place => place.place === node.id)) return [];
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
/* the level an element is, refused where it holds no items */
function levelOf(disk: DiskProject, node: Node): Node {
  if (!disk.isLevel(node)) throw invalid(`${node.found.name} does not hold items.`);
  return node;
}
/* refused where a level holds an element of a name already, whatever its capitals */
async function nameFree(disk: DiskProject, level: Node, name: string, but?: Node): Promise<void> {
  const taken = (await disk.children(level)).some(
    other => other !== but && other.found.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) throw new Refused('taken', `"${name}" already exists in ${level.found.name}.`);
}
/* the ending the one file of an element has by its kind */
const suffixOf = (disk: DiskProject, node: Node): string =>
  node.found.folder ? '' : (disk.kind(node)?.storedSuffix ?? '');

/* A new element of a kind as the last of a level: its file with what a new one starts with, or its folder with an
   .adp of its own and the files of its kind, and its entry. */
export async function add(disk: DiskProject, parent: Node, kindName: string): Promise<Worked<{ itemId: string }>> {
  const kind = disk.kindNamed(kindName);
  if (!kind) throw new Refused('unknown-kind', `There is no kind of item called ${kindName}.`);
  levelOf(disk, parent);
  if ([SOLUTION, LINK, PLAIN_FILE].includes(typeOf(kind.type)))
    throw invalid(`${parent.found.name} does not take ${inSentence(kind.label)}.`);
  const sheet = await sheetOf(disk, parent);
  const siblings = await disk.children(parent);
  const base = 'New ' + inSentence(kind.label);
  let name = base;
  for (let n = 2; siblings.some(sibling => sibling.found.name === name); n++) name = `${base} ${n}`;

  const folder = asFolder(kind);
  const disked = newDiskName(name, folder ? '' : kind.storedSuffix, await disk.names(parent.path));
  const path = join(parent.path, disked);
  const id = newShortGuid();
  /* what its tool starts a new one with, as its file keeps it */
  const starter = keptAs(kind.name, starterOf(kind.name, name) ?? '');
  const steps: Step[] = [];
  if (folder) {
    const own: Settings = { header: [SHARED_HEADER], id, name, kind: kind.type, children: [], canvas: [] };
    /* a group takes what its level takes, and a kind that names what it takes says so in its own .adp */
    if (kind.name === 'group' && sheet.settings.accepts) own.accepts = [...sheet.settings.accepts];
    else if (kind.takes.length)
      own.accepts = kind.takes.flatMap(taken => disk.kindNamed(taken)?.type ?? []).map(typeOf);
    steps.push({ do: 'folder', path });
    steps.push({ do: 'write', path: settingsPath(path), bytes: text.fresh(writeSettings(own)), base: null });
    /* the document of a kind that is kept as the files of a folder is the first of them */
    kind.storedFiles.forEach((file, at) =>
      steps.push({ do: 'write', path: join(path, file), bytes: text.fresh(at ? '' : starter), base: null }),
    );
    sheet.settings.children.push({ id, folder: disked });
  } else {
    steps.push({ do: 'write', path, bytes: text.fresh(starter), base: null });
    sheet.settings.children.push({ id, file: disked, name, kind: kind.type });
  }
  steps.push(...written(sheet));
  return { label: `Add ${name}`, steps, answer: { itemId: id } };
}

/* Another name for an element. Its file or folder follows where its name on disk was made from its name; one that was
   given a name on disk of its own keeps it. Nothing where the name is the one it has. */
export async function rename(
  disk: DiskProject,
  node: Node,
  given: string,
): Promise<Worked<Record<string, never>> | undefined> {
  const name = given.trim();
  const { found, parent } = node;
  if (!name) throw invalid('A name is required.');
  if (/[\\/:*?"<>|]/.test(name)) throw invalid('A name cannot contain \\ / : * ? " < > |');
  untouched(disk, ...filesOf(node));
  if (parent) await nameFree(disk, parent, name, node);
  if (name === found.name) return undefined;

  let disked = found.disk;
  if (parent) {
    const suffix = suffixOf(disk, node);
    const others = (await disk.names(parent.path)).filter(other => other !== found.disk);
    if (found.disk === slug(found.name) + suffix) disked = newDiskName(name, suffix, others);
    else if (found.disk === found.name + suffix) {
      /* its name on disk is its name as it is written: the new one has to be a name a folder can hold */
      disked = name + suffix;
      const refused = refusedIn(disked, others);
      if (refused) throw invalid(refused);
    }
  }
  const path = parent ? join(parent.path, disked) : '';
  const steps: Step[] = [];
  if (disked !== found.disk) steps.push({ do: 'rename', from: node.path, to: path });
  if (found.own) {
    /* a folder says its name in its own .adp */
    const own = await sheetOf(disk, node);
    own.settings.name = name;
    steps.push(...written(own, settingsPath(path)));
  }
  if (parent) {
    const sheet = await sheetOf(disk, parent);
    const entry = entryOf(sheet, node)!;
    if (found.folder) entry.folder = disked;
    else [entry.name, entry.file] = [name, disked];
    steps.push(...written(sheet));
  }
  return { label: `Rename ${found.name} to ${name}`, steps, answer: {} };
}

/* An element is deleted with everything under it: its file or folder, its entry, and what the canvas of its level
   has of it. */
export async function remove(disk: DiskProject, node: Node): Promise<Worked<{ message: string }>> {
  const { found, parent } = node;
  if (!parent) throw invalid('The project root stays');
  untouched(disk, ...filesOf(node));
  const under = await disk.children(node);
  const holds = disk.isLevel(node) && (under.length > 0 || !disk.kind(node)?.storedFiles.length);
  const sheet = await sheetOf(disk, parent, node);
  leaves(sheet, node);
  return {
    label: `Delete ${found.name}`,
    steps: [{ do: 'remove', path: node.path }, ...written(sheet), ...(await ownPlaceLeft(disk, parent, node))],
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
  const { found, parent: from } = node;
  if (!from) throw invalid('The project root stays where it is.');
  levelOf(disk, to);
  for (let at: Node | undefined = to; at; at = at.parent)
    if (at === node) throw invalid(`${found.name} cannot be moved into itself.`);
  untouched(disk, ...filesOf(node));
  const there = (await disk.children(to)).filter(other => other !== node);
  const before = there.findIndex(other => other.id === beforeId);
  const at = before < 0 ? there.length : before;
  const label = `Move ${found.name} to ${to.found.name}`;
  /* its entry goes before the entry of the element it comes before, or is the last line */
  const placed = (sheet: Sheet, entry: Entry): void => {
    const next = before < 0 ? -1 : sheet.settings.children.findIndex(other => onDisk(other) === there[at].found.disk);
    if (next < 0) sheet.settings.children.push(entry);
    else sheet.settings.children.splice(next, 0, entry);
  };

  if (to === from) {
    if ((await disk.children(to))[at] === node) return undefined;
    /* the order of a level is the order of its entries, and every element of it has one by now */
    const sheet = await sheetOf(disk, to);
    const entry = entryOf(sheet, node)!;
    sheet.settings.children = sheet.settings.children.filter(other => other !== entry);
    placed(sheet, entry);
    return { label, steps: written(sheet), answer: { message: '' } };
  }

  const kind = disk.kind(node);
  if (!disk.takes(to).includes(typeOf(found.kind)))
    throw invalid(`${to.found.name} does not take ${kind ? inSentence(kind.label) : 'an item of this kind'}.`);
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
      ...written(source),
      ...(await ownPlaceLeft(disk, from, node)),
      ...written(target),
    ],
    answer: { message: `Moved ${found.name} to ${to.found.name}` },
  };
}

/* The icon of an element: a folder's in its own .adp, a file's in its entry. Without one it has the icon of its kind
   again. */
export async function setIcon(disk: DiskProject, node: Node, icon: string): Promise<Worked<{ message: string }>> {
  const { found, parent } = node;
  untouched(disk, ...filesOf(node));
  const label = `Change the icon of ${found.name}`;
  if (found.own || !parent) {
    const sheet = await sheetOf(disk, node);
    if (icon) sheet.settings.icon = icon;
    else delete sheet.settings.icon;
    return { label, steps: written(sheet), answer: { message: `Icon saved in ${sheet.path}` } };
  }
  const sheet = await sheetOf(disk, parent);
  const entry = entryOf(sheet, node)!;
  if (icon) entry.icon = icon;
  else delete entry.icon;
  return { label, steps: written(sheet), answer: { message: `Icon saved in ${sheet.path}` } };
}
