/* A whole project as its files (project-format.md): read from the text of every file in its root folder, and written
   as those texts again. It is for a project that is held whole, as an example is and as a new project is before it is
   on disk; a program on a real folder reads one level at a time with level.ts. Nothing here reads a disk. */
import {
  isAdpDocument,
  isRegistration,
  keptNames,
  PREVIEW_FILE,
  SETTINGS_FILE,
  USER_SETTINGS_FILE,
} from '../storage/rules/names-and-paths';
import { duplicateIds, join, kindError, settingsPath, userSettingsPath, type Carried, type DiskError } from './errors';
import { kindsByEnding, type KindOnDisk, type Listed } from './level';
import { readLevel } from './level-reading';
import { readSettings, readUserSettings, writeSettings, writeUserSettings } from './write-settings';
import type { Entry, Settings, UserSettings } from '../platform/adp-file';
import { readDocument, stampDocument } from '../loader/documents';
import { toolOf as typeOf } from '../platform/kind';
import { nth } from '../platform/present';

/* the text of every file of a project, by its path from the project's root with / between its parts */
export type Files = ReadonlyMap<string, string>;

/* an element of a project: a file with its text, or a folder with what it holds */
export interface Part {
  id: string;
  name: string;
  /* its kind as an .adp names it, with its version */
  kind: string;
  icon?: string;
  /* the colour its icon is drawn in, where that is not the colour of its kind */
  colour?: string;
  /* the tools added to a file element, as the .NET XUnit Tests to a project file; a folder's are in its .adp */
  tools?: string[];
  /* the keys its kind lets its entry carry, as the NVG version of a NATO Vector Graphics file (entry-keys.ts) */
  keys?: Record<string, string>;
  /* its name on disk, in the folder of its level */
  disk: string;
  /* false for a file no .adp enters */
  entered: boolean;
  /* the text of a file element */
  text?: string;
  /* true for a file element that is an .adp of its own, which holds its id, name, kind, icon and colour itself */
  adp?: true;
  /* what a folder element holds */
  folder?: Folder;
}
export interface Folder {
  /* its .adp; the children it lists are written from the parts, not from here */
  settings: Settings;
  /* its .user.adp, where it has one */
  user?: UserSettings;
  parts: Part[];
  /* the text of every file beside the elements, by its name; one in a folder that is no element by its path from
     here */
  beside: Map<string, string>;
}
export interface ProjectRead {
  /* the root element; none when the root folder has no .adp that can be read */
  root?: Part;
  errors: DiskError[];
}

/* The types a level takes: what its .adp says, or else what its kind names, or else what any folder takes. A kind that
   is kept as the files of a folder and names none takes none. */
export function takenBy(
  settings: Settings,
  kinds: readonly KindOnDisk[],
  takes?: readonly string[],
): readonly string[] | undefined {
  if (settings.accepts) {
    return settings.accepts.map(typeOf);
  }
  const self = kinds.find(kind => typeOf(kind.type) === typeOf(settings.kind));
  if (!self?.takes?.length && !self?.storedFiles.length) {
    return takes;
  }
  return kinds.filter(kind => self.takes?.includes(kind.name)).map(kind => typeOf(kind.type));
}

/* Of the files beside the elements of a level, the ones that are entered as plain files: a file with the ending of a
   kind the level takes, which would read as an element of that kind if nothing entered it. */
export const plainFiles = (
  names: readonly string[],
  settings: Settings,
  kinds: readonly KindOnDisk[],
  takes?: readonly string[],
): string[] => {
  const taken = takenBy(settings, kinds, takes);
  return names.filter(name => kindsByEnding(name, kinds, taken).length > 0);
};

/* the names a folder holds, each a file or a folder, from the paths of the files */
function listings(files: Files): Map<string, Map<string, boolean>> {
  const folders = new Map<string, Map<string, boolean>>([['', new Map()]]);
  const within = (folder: string): Map<string, boolean> => {
    let names = folders.get(folder);
    if (!names) {
      names = new Map();
      folders.set(folder, names);
    }
    return names;
  };
  for (const path of files.keys()) {
    const parts = path.split('/');
    for (let i = 0; i < parts.length; i++) {
      within(parts.slice(0, i).join('/')).set(nth(parts, i), i < parts.length - 1);
    }
  }
  return folders;
}

/* The project the files are. kinds is the catalogue; an element of a kind it does not hold is read all the same and is
   an error. takes names the types a folder takes when neither its .adp nor its kind says: of the files nobody
   entered, only one of a kind its level takes is an element. */
export function readProject(files: Files, kinds: readonly KindOnDisk[], takes?: readonly string[]): ProjectRead {
  const errors: DiskError[] = [];
  const carried: Carried[] = [];
  const folders = listings(files);
  const own = (folder: string): ReturnType<typeof readSettings> | undefined => {
    const text = files.get(settingsPath(folder));
    return text === undefined ? undefined : readSettings(text);
  };
  /* every file under a folder that is no element, by its path from the level's folder */
  const loose = (folder: string, under: string, into: Map<string, string>): void => {
    for (const [name, isFolder] of folders.get(join(folder, under)) ?? []) {
      const path = join(under, name);
      if (isFolder) {
        loose(folder, path, into);
      } else {
        into.set(path, files.get(join(folder, path)) ?? '');
      }
    }
  };
  const folderOf = (path: string, settings: Settings): Folder => {
    const names = folders.get(path) ?? new Map<string, boolean>();
    /* the files a kind keeps its folder's document in are none of its elements */
    const self = kinds.find(kind => typeOf(kind.type) === typeOf(settings.kind));
    const kept = new Set(keptNames(self?.storedFiles ?? [], path.slice(path.lastIndexOf('/') + 1)));
    const listing: Listed[] = [...names].map(([name, folder]) =>
      folder
        ? { name, folder, own: own(join(path, name)) }
        : isAdpDocument(name) && !kept.has(name) && !isRegistration(files.get(join(path, name)) ?? '')
          ? { name, folder, document: readDocument(files.get(join(path, name)) ?? '') }
          : { name, folder },
    );
    const level = readLevel(path, settings, listing, kinds, takenBy(settings, kinds, takes));
    errors.push(...level.errors);
    carried.push(...level.carried);
    const beside = new Map<string, string>();
    for (const name of level.files) {
      if (name !== SETTINGS_FILE && name !== USER_SETTINGS_FILE && name !== PREVIEW_FILE) {
        beside.set(name, files.get(join(path, name)) ?? '');
      }
    }
    const elements = new Set(level.items.filter(item => item.folder).map(item => item.disk));
    for (const [name, isFolder] of names) {
      if (isFolder && !elements.has(name)) {
        loose(path, name, beside);
      }
    }
    const folder: Folder = {
      settings,
      parts: level.items.map((item): Part => {
        const at = join(path, item.disk);
        const part: Part = { id: item.id, name: item.name, kind: item.kind, disk: item.disk, entered: item.entered };
        if (item.icon) {
          part.icon = item.icon;
        }
        if (item.colour) {
          part.colour = item.colour;
        }
        if (!item.folder && item.tools?.length) {
          part.tools = [...item.tools];
        }
        if (item.keys) {
          part.keys = { ...item.keys };
        }
        if (item.adp) {
          part.adp = true;
        }
        if (item.folder) {
          if (item.own) {
            part.folder = folderOf(at, item.own);
          }
        } else {
          part.text = files.get(at) ?? '';
        }
        return part;
      }),
      beside,
    };
    const user = files.get(userSettingsPath(path));
    if (user !== undefined) {
      const read = readUserSettings(user);
      if ('error' in read) {
        errors.push({
          code: 'unreadable-settings',
          message: `${userSettingsPath(path)} cannot be read. ${read.error}`,
          paths: [userSettingsPath(path)],
        });
      } else {
        folder.user = read.settings;
      }
    }
    return folder;
  };

  const top = own('');
  if (!top || 'error' in top) {
    errors.push({
      code: 'unreadable-settings',
      message: top ? `${SETTINGS_FILE} cannot be read. ${top.error}` : `The folder has no ${SETTINGS_FILE}.`,
      paths: [SETTINGS_FILE],
    });
    return { errors };
  }
  const settings = top.settings;
  carried.push({ id: settings.id, settings: SETTINGS_FILE, path: '', name: settings.name });
  const root: Part = {
    id: settings.id,
    name: settings.name,
    kind: settings.kind,
    disk: '',
    entered: true,
    folder: folderOf('', settings),
  };
  if (settings.icon) {
    root.icon = settings.icon;
  }
  if (settings.colour) {
    root.colour = settings.colour;
  }
  /* the root is an item as its children are: a kind no tool here knows is said of it too, which no level above it
     would say (Peter, 2026-12-20: a linked component whose tool was gone read as a group, and nothing said so) */
  const wrong = settings.kind
    ? kindError(
        settings.kind,
        kinds.map(kind => kind.type),
        SETTINGS_FILE,
        settings.id,
      )
    : undefined;
  if (wrong) {
    errors.push(wrong);
  }
  errors.push(...duplicateIds(carried));
  return { root, errors };
}

/* how a part is entered in the .adp of its level: a folder by its name, a file with its name and kind as well, and a
   file that is an .adp of its own by its name alone */
function entryOf(part: Part): Entry {
  if (part.folder) {
    return { id: part.id, folder: part.disk };
  }
  if (part.adp) {
    return { id: part.id, file: part.disk };
  }
  const entry: Entry = { id: part.id, file: part.disk, name: part.name, kind: part.kind };
  if (part.icon) {
    entry.icon = part.icon;
  }
  if (part.colour) {
    entry.colour = part.colour;
  }
  if (part.tools?.length) {
    entry.tools = [...part.tools];
  }
  if (part.keys && Object.keys(part.keys).length) {
    entry.keys = { ...part.keys };
  }
  return entry;
}

/* The files a project is, from its root element: the .adp of every folder with the parts it holds entered in their
   order, its .user.adp where it has one, the text of every file element and of every file beside them. */
export function writeProject(root: Part): Map<string, string> {
  const files = new Map<string, string>();
  const write = (path: string, part: Part): void => {
    const folder = part.folder;
    if (!folder) {
      /* a folder element whose own .adp could not be read has neither, and nothing is written of it */
      /* a file that is an .adp of its own says what the part is now */
      if (part.text !== undefined) {
        files.set(
          path,
          part.adp
            ? stampDocument(part.text, {
                id: part.id,
                name: part.name,
                kind: part.kind,
                icon: part.icon,
                colour: part.colour,
              })
            : part.text,
        );
      }
      return;
    }
    const settings: Settings = {
      ...folder.settings,
      id: part.id,
      name: part.name,
      kind: part.kind,
      children: folder.parts.filter(child => child.entered).map(entryOf),
    };
    if (part.icon) {
      settings.icon = part.icon;
    } else {
      delete settings.icon;
    }
    if (part.colour) {
      settings.colour = part.colour;
    } else {
      delete settings.colour;
    }
    files.set(settingsPath(path), writeSettings(settings));
    if (folder.user) {
      files.set(userSettingsPath(path), writeUserSettings(folder.user));
    }
    for (const [name, text] of folder.beside) {
      files.set(join(path, name), text);
    }
    for (const child of folder.parts) {
      write(join(path, child.disk), child);
    }
  };
  write('', root);
  return files;
}
