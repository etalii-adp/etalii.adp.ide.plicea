/* The files of a level of the hierarchy, and their entries with a stamp of what they held. */
import * as text from '../files/text';
import type { Step } from '../files/write';
import { type Node, levelPath } from '../nodes';
import { type Entry, type Settings, isFlow, isPlace } from '../../../platform/adp-file';
import { Refused } from '../../../storage/backend';
import type { DiskProject } from '../project';
import { disables, settingsPath, userSettingsPath } from '../../../disk/errors';
import { readBytes } from '../../../files';
import { newShortGuid } from '../../../storage/ids';
import { readSettings, readUserSettings, writeSettings, writeUserSettings } from '../../../disk/write-settings';
import { readDocument, stampDocument } from '../../../loader/documents';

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

export const onDisk = (entry: Entry): string => entry.folder ?? entry.file ?? '';
export const invalid = (why: string): Refused => new Refused('invalid', why);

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
export const filesOf = (node: Node): string[] =>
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
export function entryFor(node: Node, disk = node.found.disk): Entry {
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
export const entryOf = (sheet: Sheet, node: Node): Entry | undefined =>
  sheet.settings.children.find(entry => onDisk(entry) === node.found.disk);
/* The .adp of a folder element, read from disk for a command. The elements of its level nobody entered are entered
   after the others, in the order they show in; one the command takes out of the level is not. Of a link that is read
   as it is checked out it is the .adp of the folder the link leads to. */
export function sheetOf(disk: DiskProject, node: Node, leaving?: Node): Promise<Sheet> {
  return sheetAt(disk, node, levelPath(node), leaving);
}
/* The .adp a folder element says its own name, icon and colour in, which of a link is that of the link itself. */
export const ownSheetOf = (disk: DiskProject, node: Node): Promise<Sheet> =>
  sheetAt(disk, node, settingsPath(node.path));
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
export async function stamped(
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
export function leaves(sheet: Sheet, node: Node): void {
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
export async function ownPlaceLeft(disk: DiskProject, level: Node, node: Node): Promise<Step[]> {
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
