/* A project of the storage in the page as the files of the form (project-format.md): every item, the text of its
   document, the files beside the items, the layout, the arrows and the notes of every level. The examples under
   examples/ were written with it once, from the showcase as it was, and the tests hold that a world that starts from
   them is written as the same files again. */
import { fileOf, keptOf } from '../../src/backend/backends/_example/kept';
import type { World, ProjectState } from '../../src/backend/backends/common/server/core';
import { settingsOf, startFile, userSettingsOf, writtenFile } from '../../src/backend/backends/common/server/files';
import { childrenOf, disk, keptAsAdp, kindOf, startText } from '../../src/backend/backends/common/server/project';
import { isPlainFile } from '../../src/backend/disk/level';
import type { Folder, Part } from '../../src/backend/disk/project';
import { newAttributesFile, newIgnoreFile, ATTRIBUTES_FILE, IGNORE_FILE } from '../../src/backend/disk/root-files';
import { isNote } from '../../src/backend/disk/settings';
import type { Item } from '../../src/storage/gen/adp/storage/v1/solution_pb';

/* moment gives a moment as a file holds it, from the moment the storage in the page has */
export function projectOf(world: World, state: ProjectState, moment: (at: string) => string): Part {
  const text = (item: Item): string =>
    keptOf(
      kindOf(world, item).tool,
      state.documents.get(item.id)?.text ?? startText(world, state, item),
      id => state.items.get(id)?.name ?? '',
    );
  const file = (owner: Item, name: string): string => fileOf(startFile(world, state, owner, name).text ?? '');

  const partOf = (item: Item, top: boolean): Part | undefined => {
    const kind = kindOf(world, item);
    if (kind.storedInside) return undefined;
    const part: Part = {
      id: item.id,
      name: item.name,
      kind: kind.type,
      disk: top ? '' : disk(world, item),
      entered: true,
    };
    if (item.icon) part.icon = item.icon;
    /* a document that is an .adp of its own is entered by its file alone */
    if (keptAsAdp(kind)) part.adp = true;
    if (!item.container && !kind.storedFiles.length) {
      part.text = text(item);
      return part;
    }
    const settings = settingsOf(world, state, item);
    for (const line of settings.canvas) if (isNote(line)) line.at = moment(line.at);
    const folder: Folder = { settings, parts: [], beside: new Map() };
    part.folder = folder;
    part.kind = settings.kind;
    /* a link holds where it leads: what shows under it is of the project in its root folder */
    if (settings.link?.root) return part;
    const own = userSettingsOf(world, state, item);
    if (own.canvas.length || own.view || own.showAllFiles !== undefined) folder.user = own;
    if (top) {
      folder.beside.set(IGNORE_FILE, newIgnoreFile());
      folder.beside.set(ATTRIBUTES_FILE, newAttributesFile());
    }
    /* a kind that is kept as the files of a folder keeps its document in the first of them; a web page is written to
       both of its files from its document */
    kind.storedFiles.forEach((name, i) =>
      folder.beside.set(name, i || writtenFile(world, item, name, '') !== undefined ? file(item, name) : text(item)),
    );
    for (const child of childrenOf(state, item)) {
      const made = partOf(child, false);
      if (made) folder.parts.push(made);
    }
    const plain = settings.children.filter(entry => !!entry.kind && isPlainFile({ kind: entry.kind }));
    for (const entry of plain)
      folder.parts.push({
        id: entry.id,
        name: entry.file!,
        kind: entry.kind!,
        disk: entry.file!,
        entered: true,
        text: file(item, entry.file!),
      });
    for (const name of item.files)
      if (!plain.some(entry => entry.file === name)) folder.beside.set(name, file(item, name));
    return part;
  };
  return partOf(state.items.get(state.kept.solution!.rootId)!, true)!;
}
