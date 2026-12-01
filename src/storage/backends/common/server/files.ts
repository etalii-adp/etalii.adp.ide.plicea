/* The files a folder has beside its elements, as the text they hold: the settings of the folder, what a person set for
   themselves, and any other file that nothing was written of yet. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type { FileTextSchema } from '../../../gen/adp/storage/v1/content_pb';
import { ViewMode, type Place } from '../../../gen/adp/storage/v1/levels_pb';
import type { Item } from '../../../gen/adp/storage/v1/solution_pb';
import {
  writeSettings,
  writeUserSettings,
  type Entry,
  type PlaceLine,
  type Settings,
  type UserSettings,
} from '../../../disk/settings';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../rules';
import type { ProjectState, World } from './core';
import { childrenOf, disk, exampleOf, kindOf, levelOf } from './project';

/* a child as the .adp of its level enters it: a folder by its name, a file with its name and kind as well. What is
   kept inside the file of its parent is not entered */
function entryOf(world: World, child: Item): Entry[] {
  const kind = kindOf(world, child);
  if (kind.storedInside) return [];
  if (child.container || kind.storedFiles.length) return [{ id: child.id, folder: disk(world, child) }];
  const entry: Entry = { id: child.id, file: disk(world, child), name: child.name, kind: kind.type };
  if (child.icon) entry.icon = child.icon;
  return [entry];
}
const placed = (places: readonly Place[]): PlaceLine[] =>
  places.map(place => ({ place: place.itemId, x: place.x, y: place.y }));

/* The text of a folder's .adp file, or of its .user.adp file: what the level keeps, written as a project on disk has
   it (project-format.md). */
export function settingsText(world: World, state: ProjectState, owner: Item, user: boolean): string {
  const level = levelOf(state, owner.id);
  if (user) {
    const own: UserSettings = {
      header: [`# Your personal overrides for ${owner.name}. Ignored by git, so they stay on this computer.`],
      canvas: placed(level?.ownLayout ?? []),
    };
    if (level?.view) own.view = level.view === ViewMode.FILES ? 'files' : 'logical';
    if (level?.showAll !== undefined) own.showAllFiles = level.showAll;
    return writeUserSettings(own);
  }
  const shared: Settings = {
    header: [`# Shared settings for ${owner.name}. Committed with the project.`],
    id: owner.id,
    name: owner.name,
    kind: kindOf(world, owner).type,
    children: childrenOf(state, owner).flatMap(child => entryOf(world, child)),
    canvas: [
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
    ],
  };
  if (owner.icon) shared.icon = owner.icon;
  if (owner.link) shared.link = { repository: owner.link.repository, ref: owner.link.ref };
  return writeSettings(shared);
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
   copy of one, and a plain one for any other project that was made here */
export const startFile = (
  world: World,
  state: ProjectState,
  owner: Item,
  path: string,
): MessageInitShape<typeof FileTextSchema> =>
  state.kept.made
    ? (exampleOf(world, state)?.file(state, owner, path, world) ?? plainFile(world, state, owner, path))
    : world.seed.file(state, owner, path, world);
