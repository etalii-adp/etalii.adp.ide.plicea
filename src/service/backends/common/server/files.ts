/* The files a folder has beside its elements, as the text they hold: the settings of the folder, what a person set for
   themselves, the two files a web page is written to from its document, and any other file that nothing was written
   of yet. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type { FileTextSchema } from '../../../../storage/gen/adp/storage/v1/content_pb';
import { ViewMode, type Place } from '../../../../storage/gen/adp/storage/v1/levels_pb';
import type { Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import { PLAIN_FILE } from '../../../disk/level';
import { plainFiles } from '../../../disk/project';
import {
  writeSettings,
  SHARED_HEADER,
  USER_HEADER,
  writeUserSettings,
  type Entry,
  type PlaceLine,
  type Settings,
  type UserSettings,
  type View,
} from '../../../disk/settings';
import { shortGuidOf } from '../../../../storage/ids';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../../storage/rules';
import type { ProjectState, World } from '../../../common/core';
import { childrenOf, disk, exampleOf, folderOf, keptAsAdp, kindOf, levelOf, startText } from '../../../common/project';
import { starterOf } from '../../../common/starters';
import { toolOf as typeOf } from '../../../../tools/kind';

/* a child as the .adp of its level enters it: a folder by its name, a file with its name and kind as well, and a file
   that is an .adp of its own by its name alone. What is kept inside the file of its parent is not entered */
function entryOf(world: World, child: Item): Entry[] {
  const kind = kindOf(world, child);
  if (kind.storedInside) return [];
  if (child.container || kind.storedFiles.length) return [{ id: child.id, folder: disk(world, child) }];
  if (keptAsAdp(kind)) return [{ id: child.id, file: disk(world, child) }];
  const entry: Entry = { id: child.id, file: disk(world, child), name: child.name, kind: kind.type };
  if (child.icon) entry.icon = child.icon;
  if (child.colour) entry.colour = child.colour;
  return [entry];
}
const placed = (places: readonly Place[]): PlaceLine[] =>
  places.map(place => ({ place: place.itemId, x: place.x, y: place.y }));
/* the kind the .adp of a link is of */
const LINK = 'adp/structure-link';
const wordOf = (view: ViewMode): View => (view === ViewMode.FILES ? 'files' : 'logical');
/* how a level shows for everybody: what the files it started from say, where it started from files */
const sharedView = (world: World, state: ProjectState, owner: Item): ViewMode =>
  (state.kept.made ? exampleOf(world, state)?.view?.(owner) : world.seed.view?.(owner)) ?? ViewMode.UNSPECIFIED;
/* the id a file beside the elements has when it is entered as a plain file */
export const plainFileId = (owner: Item, name: string): string => shortGuidOf(owner.id + '/' + name);

/* The files beside the elements that the .adp enters as plain files. Entered files show first, in the order they are
   entered, and the others after them in the order of their names. So the ones that must be entered (needed: a file
   that would read as an element) are, and where that does not give the order the files have, all of them are. */
export function enteredFiles(files: readonly string[], needed: readonly string[]): string[] {
  const must = files.filter(name => needed.includes(name));
  const read = [...must, ...files.filter(name => !needed.includes(name)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))];
  return read.every((name, i) => name === files[i]) ? must : [...files];
}

/* A kind kept as the files of a folder (project-format.md, section 12; a web page) is its .adp and the files its tool's
   folder form names. Its document is what its tool is handed of them, and each of them is written from it. */
/* the document of such an item, from its text; one nothing was written of yet is what a new one starts as */
const folderDocument = (world: World, item: Item, document: string): unknown =>
  JSON.parse(document || starterOf(kindOf(world, item).name, item.name) || '{}');
/* the text of an item's document as it is now */
const documentText = (world: World, state: ProjectState, item: Item): string =>
  state.documents.get(item.id)?.text ?? startText(world, state, item);
/* The text of a file that is written from the document of its item, from the text of that document and without the
   line end it ends in: a file the folder form of its kind names. Any other file is none. */
export function writtenFile(world: World, item: Item, path: string, document: string): string | undefined {
  const form = folderOf(kindOf(world, item));
  if (!form?.files.includes(path)) return undefined;
  const text = form.write(item.name, folderDocument(world, item, document))[path] ?? '';
  return text.endsWith('\n') ? text.slice(0, -1) : text;
}
/* The files a change of an item's document can change, each with the text it has now, by their names: the files of a
   kind kept as a folder and its .adp. None for any other item, whose document is one file. */
export function writtenFiles(world: World, state: ProjectState, item: Item): Map<string, string> {
  const files = new Map<string, string>();
  const form = folderOf(kindOf(world, item));
  if (!form) return files;
  const document = documentText(world, state, item);
  for (const path of form.files) files.set(path, writtenFile(world, item, path, document) ?? '');
  files.set(SETTINGS_FILE, settingsText(world, state, item, false));
  return files;
}

/* What the .adp of a folder holds (project-format.md): the element itself, its children in their order, and what is on
   its canvas. A link holds where it leads, and nothing of what shows under it. A web page holds what its document
   says of its components and of its sections as well. */
export function settingsOf(world: World, state: ProjectState, owner: Item): Settings {
  const kinds = [...world.kinds.values()];
  const settings: Settings = {
    header: [SHARED_HEADER],
    id: owner.id,
    name: owner.name,
    kind: kindOf(world, owner).type,
    children: [],
    canvas: [],
  };
  if (owner.icon) settings.icon = owner.icon;
  if (owner.colour) settings.colour = owner.colour;
  if (owner.link?.root) {
    /* in the hierarchy it is of the kind the linked project's root is; its own file says that it is a link */
    settings.kind = kinds.find(kind => typeOf(kind.type) === LINK)?.type ?? LINK;
    settings.link = { repository: owner.link.repository, root: owner.link.root };
    if (owner.link.ref) settings.link.ref = owner.link.ref;
    return settings;
  }
  const level = levelOf(state, owner.id);
  const view = sharedView(world, state, owner);
  if (view) settings.view = wordOf(view);
  if (owner.accepts.length) settings.accepts = owner.accepts.map(name => typeOf(world.kinds.get(name)?.type ?? name));
  if (owner.link) settings.link = { repository: owner.link.repository, ref: owner.link.ref };
  const defaults = world.catalogue.defaultAccepts.map(name => typeOf(world.kinds.get(name)?.type ?? name));
  const plain = kinds.find(kind => typeOf(kind.type) === PLAIN_FILE)?.type ?? PLAIN_FILE;
  settings.children = [
    ...childrenOf(state, owner).flatMap(child => entryOf(world, child)),
    ...enteredFiles(owner.files, plainFiles(owner.files, settings, kinds, defaults)).map((name): Entry => ({
      id: plainFileId(owner, name),
      file: name,
      name,
      kind: plain,
    })),
  ];
  settings.canvas = [
    ...placed(level?.layout ?? []),
    ...owner.flows.map(flow => ({ from: flow.fromId, to: flow.toId })),
    ...(level?.notes ?? []).map(note => ({
      note: note.id,
      by: note.author,
      at: note.addedAt,
      colour: note.colour,
      box: { x: note.box?.x ?? 0, y: note.box?.y ?? 0, width: note.box?.width ?? 0, height: note.box?.height ?? 0 },
      text: note.text,
    })),
  ];
  const form = folderOf(kindOf(world, owner));
  if (form) Object.assign(settings, form.settings(folderDocument(world, owner, documentText(world, state, owner))));
  world.settingsMore(state, owner, settings);
  return settings;
}
/* What the .user.adp of a folder holds: how one person has the level show where that is not how it shows for
   everybody, and the places that person gave its elements. */
export function userSettingsOf(world: World, state: ProjectState, owner: Item): UserSettings {
  const level = levelOf(state, owner.id);
  const own: UserSettings = {
    header: [USER_HEADER],
    canvas: placed(level?.ownLayout ?? []),
  };
  if (level?.view && level.view !== sharedView(world, state, owner)) own.view = wordOf(level.view);
  if (level?.showAll !== undefined) own.showAllFiles = level.showAll;
  return own;
}

/* The text of a folder's .adp file, or of its .user.adp file: what the level keeps, written as a project on disk has
   it (project-format.md). */
export function settingsText(world: World, state: ProjectState, owner: Item, user: boolean): string {
  return user ? writeUserSettings(userSettingsOf(world, state, owner)) : writeSettings(settingsOf(world, state, owner));
}

/* a file of a project that nothing brought the files of: the settings of its folder, and of any other file only what
   it is of */
export function plainFile(
  world: World,
  state: ProjectState,
  owner: Item,
  path: string,
): MessageInitShape<typeof FileTextSchema> {
  const name = path.split('/').pop() ?? path;
  if (name === SETTINGS_FILE) return { text: settingsText(world, state, owner, false), holds: '' };
  if (name === USER_SETTINGS_FILE) return { text: settingsText(world, state, owner, true), holds: '' };
  return { text: `# ${path}\nitem: ${owner.id}\nname: "${owner.name}"\nkind: ${kindOf(world, owner).type}`, holds: '' };
}
/* a file as a project starts with it: what the seed gives for the projects it brought, what its example gives for a
   copy of one, and a plain one for any other project that was made here. A file that is written from the document of
   its item holds what that document says now, in every project. */
export function startFile(
  world: World,
  state: ProjectState,
  owner: Item,
  path: string,
): MessageInitShape<typeof FileTextSchema> {
  const written = writtenFile(world, owner, path, documentText(world, state, owner));
  if (written !== undefined) return { text: written, holds: '' };
  return state.kept.made
    ? (exampleOf(world, state)?.file(state, owner, path, world) ?? plainFile(world, state, owner, path))
    : world.seed.file(state, owner, path, world);
}
