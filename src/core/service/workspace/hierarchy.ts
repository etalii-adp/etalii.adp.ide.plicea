/* What a command on the hierarchy writes (research R7, R10; FR-009, FR-017, FR-019, FR-021): the file or folder of an
   element and the .adp of its level together, worked out as the steps of one change (write.ts) before anything is
   touched.

   - An element keeps its id through a rename and a move, and its file or folder is renamed, never copied: git sees one
     rename.
   - A file that is an .adp of its own (a knowledge table) says its id, name, kind, icon and the color of its icon
     itself, as a folder does in its .adp: its entry names its file and nothing else, and a rename, an icon and a
     color are written in the file.
   - A new entry is the last line of its list, and no other line is rewritten.
   - An .adp is written only where the command changes what it holds. The elements of that level nobody entered are
     entered with it then, each under the id it goes by and in the place it shows at, so a window that shows one keeps
     it. Entering alone is no change: no .adp is written only to enter an element (FR-012).
   - A file an error touches is not written, moved or removed (FR-025).

   Nothing here changes a file: what is worked out is carried out as a whole or not at all. */
import * as text from './files/text';
import type { DiskProject } from './project';
import { type Node, leadsToOwn } from './nodes';
import {
  type Worked,
  entryOf,
  filesOf,
  invalid,
  ownSheetOf,
  sheetOf,
  stamped,
  untouched,
  written,
} from './hierarchy/sheets';
import { levelOf, nameFree, own } from './hierarchy/add';
import { present } from '../../platform/present';
import { iconColors } from '../../platform/kind/symbols';
import { entryKeysOf, entryValueFault } from '../catalogue/entry-keys';
import { drop } from '../../platform/drop';
import { Refused } from '../../storage/backend';
import { LINK as LINK_KIND, SYSTEM_TYPES } from '../../loader/system';
import { toolOf as typeOf } from '../../platform/kind';
import { inSentence } from '../../storage/rules/names-and-paths';
import { NotFollowed, OWN } from './files/links';
import type { Settings } from '../../platform/adp-file';
import { rootOf } from './files/links/links-class';
import { named } from './hierarchy/rename';
import { newDiskName } from '../../disk/names';
import { join, settingsPath } from '../../disk/errors';
import { newShortGuid } from '../../storage/ids';
import { SHARED_HEADER } from '../../disk/pairs-of';
import { writeSettings } from '../../disk/write-settings';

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

/* The color the icon of an element is drawn in, kept where its icon is: a folder's in its own .adp, a file's in its
   entry, and that of a file that is an .adp of its own in that file. Without one its icon has the color of its kind
   again. */
export async function setColor(disk: DiskProject, node: Node, colour: string): Promise<Worked<{ message: string }>> {
  if (colour && !iconColors().includes(colour)) {
    throw invalid(`An icon cannot be ${colour}. It is one of ${iconColors().join(', ')}.`);
  }
  const { found, parent } = own(node);
  untouched(disk, ...filesOf(node));
  const label = `Change the color of ${found.name}`;
  if (found.own || !parent) {
    const sheet = await ownSheetOf(disk, node);
    if (colour) {
      sheet.settings.colour = colour;
    } else {
      delete sheet.settings.colour;
    }
    return { label, steps: written(sheet), answer: { message: `Color saved in ${sheet.path}` } };
  }
  if (found.adp) {
    return {
      label,
      steps: await stamped(disk, node, { colour }),
      answer: { message: `Color saved in ${node.path}` },
    };
  }
  const sheet = await sheetOf(disk, parent);
  const entry = present(entryOf(sheet, node), 'entryOf(sheet, node)');
  if (colour) {
    entry.colour = colour;
  } else {
    delete entry.colour;
  }
  return { label, steps: written(sheet), answer: { message: `Color saved in ${sheet.path}` } };
}

/* The tools added to an element, as the .NET xUnit tests to a solution (Peter, 2026-12-20): the ways they add to its
   kind show on it alone. Kept where its color is: a folder's in its own .adp, a file's in its entry. A file that is an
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
