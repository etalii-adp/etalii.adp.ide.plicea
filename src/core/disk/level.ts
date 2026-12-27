/* A folder's listing read as the elements of a level (project-format.md, section 4): what its .adp enters, what is on
   disk and was never entered, and what is wrong between the two. It is a function of the settings and the listing: it
   reads no disk and writes nothing. */
import { shortGuidOf } from '../storage/ids';
import {
  isAdpDocument,
  isOwnAdp,
  keptNames,
  PREVIEW_FILE,
  SETTINGS_FILE,
  USER_SETTINGS_FILE,
} from '../storage/rules/names-and-paths';
import { join, kindError, settingsPath, type Carried, type DiskError } from './errors';
import { foldedName, refusedName } from './names';
import type { Read } from './pairs-of';
import type { Settings } from '../platform/adp-file';
import type { DocumentIdentity } from '../platform/adp-file';
import { toolOf as typeOf } from '../platform/kind';
import { FILE_TYPE } from '../loader/system';
import { textOrder } from '../platform/order';

/* how a kind is kept, as the catalogue says it: the type an .adp names it by, the ending of its one file, the files of
   its folder, or inside the file of its parent */
export interface KindOnDisk {
  readonly name: string;
  readonly type: string;
  readonly storedSuffix: string;
  readonly storedFiles: readonly string[];
  readonly storedInside: boolean;
  /* the other endings a file of it may have, as .ily beside .ly (etalii.adp spec 120) */
  readonly alsoSuffixes?: readonly string[];
  /* the names of the kinds an element of it can hold, where the kind decides that */
  readonly takes?: readonly string[];
}
/* one name in a folder; for a subfolder, what its own .adp read as, when it has one; for a file that is an .adp of
   its own, what it read as */
export interface Listed {
  name: string;
  folder: boolean;
  own?: Read<Settings>;
  document?: { identity: DocumentIdentity } | { error: string };
}
/* an element of a level as its files give it */
export interface Found {
  id: string;
  name: string;
  /* its kind as its .adp names it, with its version; empty when nothing says it */
  kind: string;
  icon?: string;
  /* the colour its icon is drawn in, where that is not the colour of its kind */
  colour?: string;
  /* the keys its kind lets its entry carry (entry-keys.ts), for a file entered with its name and kind */
  keys?: Record<string, string>;
  /* the tools added to a file entered with its name and kind; a folder's are in its own settings */
  tools?: string[];
  /* its name on disk, in the level's folder */
  disk: string;
  folder: boolean;
  /* false for what is on disk and no .adp enters: its id is made from its path and kept nowhere */
  entered: boolean;
  /* a folder element's own settings */
  own?: Settings;
  /* true for a file that is an .adp of its own: its id, name, kind, icon and colour are in it, and its entry names
     its file */
  adp?: true;
}
export interface Level {
  /* the elements, in their order: the entered ones as the .adp lists them, then folders nobody listed, then files
     nobody entered, each by name */
  items: Found[];
  /* the files beside the elements */
  files: string[];
  errors: DiskError[];
  /* which id each element carries and where, for the errors that span a project */
  carried: Carried[];
}

/* The kind of a file that is entered and is no element: it is a file beside the elements, and shows where the files
   of the folder show. That is how a file with the ending of a kind the level takes stays a plain file. */
export const PLAIN_FILE = FILE_TYPE;
export const isPlainFile = (found: { kind: string }): boolean => typeOf(found.kind) === PLAIN_FILE;

/* the files a folder has beside its elements that are never an element */
const OWN = new Set([SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE, '.gitignore', '.gitattributes']);
/* and those that are about the folder itself, as the .dependencies.adp a tool keeps of it, with that tool here or not */
const isOfFolder = (name: string): boolean => OWN.has(name) || (name.startsWith('.') && isAdpDocument(name));
const byName = (a: { disk: string }, b: { disk: string }): number => (a.disk < b.disk ? -1 : a.disk > b.disk ? 1 : 0);

/* the kinds a file nobody entered can be of: the kinds the level takes whose ending the file has, where the longest
   ending decides. More than one is kept with one ending where each is a document that is an .adp of its own, whose
   file names its kind. */
export function kindsByEnding(
  file: string,
  kinds: readonly KindOnDisk[],
  takes?: readonly string[],
): readonly KindOnDisk[] {
  const fits = kinds.filter(kind => endingOf(file, kind) && (!takes || takes.includes(typeOf(kind.type))));
  const longest = Math.max(0, ...fits.map(kind => endingOf(file, kind).length));
  return fits.filter(kind => endingOf(file, kind).length === longest);
}
/* the ending of a kind a file's name has, its stored one or another it may have (alsoSuffixes), the longest where
   several fit; empty where none does, or the name is no more than the ending */
export function endingOf(file: string, kind: Pick<KindOnDisk, 'storedSuffix' | 'alsoSuffixes'>): string {
  if (!kind.storedSuffix) {
    return '';
  }
  const endings = [kind.storedSuffix, ...(kind.alsoSuffixes ?? [])].filter(
    ending => file.length > ending.length && file.endsWith(ending),
  );
  return endings.reduce((longest, ending) => (ending.length > longest.length ? ending : longest), '');
}
/* the kind a file nobody entered is of by its ending alone: none when no kind or more than one fits */
export function kindByEnding(
  file: string,
  kinds: readonly KindOnDisk[],
  takes?: readonly string[],
): KindOnDisk | undefined {
  const best = kindsByEnding(file, kinds, takes);
  return best.length === 1 ? best[0] : undefined;
}

/* The level of a folder. folder is its path from the project's root (empty for the root), settings what its .adp
   holds, listing what the folder holds, kinds the catalogue, and takes the types the level takes when it says so.
   A kind that is kept as the files of a folder has those files for itself: they are never elements of it, and of
   the files nobody entered it takes only the kinds it names. */
export function readLevel(
  folder: string,
  settings: Settings,
  listing: readonly Listed[],
  kinds: readonly KindOnDisk[],
  takes?: readonly string[],
  /* the name the files its kind keeps it as go by, where they are named after the folder: the folder's own */
  called = folder.slice(folder.lastIndexOf('/') + 1),
): Level {
  const items: Found[] = [];
  const errors: DiskError[] = [];
  const carried: Carried[] = [];
  const own = settingsPath(folder);
  const used = new Set<string>();
  /* by name, so that a folder of ten thousand files is read in one pass (SC-013); the first of a name is the one */
  const named = new Map<string, Listed>();
  for (const listed of listing) {
    if (!named.has(listed.name)) {
      named.set(listed.name, listed);
    }
  }
  const onDisk = (name: string): Listed | undefined => named.get(name);
  const self = kinds.find(kind => typeOf(kind.type) === typeOf(settings.kind));
  /* the files of a kind kept as the files of a folder, named after the folder where its kind says so */
  const kept = new Set(keptNames(self?.storedFiles ?? [], called));
  const taken =
    takes ??
    (self?.storedFiles.length
      ? kinds.filter(kind => self.takes?.includes(kind.name)).map(kind => typeOf(kind.type))
      : undefined);

  for (const entry of settings.children) {
    const disk = entry.folder ?? entry.file ?? '';
    const listed = onDisk(disk);
    const path = join(folder, disk);
    const shown = entry.name ?? disk;
    if (!listed || listed.folder !== !!entry.folder) {
      errors.push({
        code: 'gone',
        message: `"${shown}" is entered in ${own || SETTINGS_FILE} and its ${entry.folder ? 'folder' : 'file'}, ${path}, is not there.`,
        paths: [own],
        itemId: entry.id,
      });
      continue;
    }
    used.add(disk);
    /* a document that is an .adp of its own holds its name, kind, icon and colour itself, as a folder's own .adp
       does */
    if (entry.file && entry.name === undefined) {
      const read = listed.document;
      const named =
        read && !('error' in read) ? kinds.find(kind => typeOf(kind.type) === typeOf(read.identity.kind)) : undefined;
      const why = !read
        ? 'Nothing read it.'
        : 'error' in read
          ? read.error
          : named && !isOwnAdp(named)
            ? `It names the kind ${read.identity.kind}, which is not kept as an ${SETTINGS_FILE} of its own.`
            : undefined;
      if (!read || 'error' in read || why) {
        errors.push({
          code: 'unreadable-settings',
          message: `${path} cannot be read. ${why}`,
          paths: [path],
          itemId: entry.id,
          asText: true,
        });
        items.push({ id: entry.id, name: disk, kind: '', disk, folder: false, entered: true, adp: true });
        carried.push({ id: entry.id, settings: own, path, name: disk });
        continue;
      }
      const { identity } = read;
      if (identity.id !== entry.id) {
        errors.push({
          code: 'id-mismatch',
          message: `${own} enters ${path} with the id ${entry.id}, and ${path} gives it ${identity.id}.`,
          paths: [own, path],
          itemId: entry.id,
          asText: true,
        });
      }
      items.push({
        id: entry.id,
        name: identity.name,
        kind: identity.kind,
        icon: identity.icon,
        colour: identity.colour,
        disk,
        folder: false,
        entered: true,
        adp: true,
      });
      carried.push({ id: entry.id, settings: own, path, name: identity.name });
      continue;
    }
    if (entry.file) {
      items.push({
        id: entry.id,
        name: entry.name ?? disk,
        kind: entry.kind ?? '',
        icon: entry.icon,
        colour: entry.colour,
        ...(entry.keys ? { keys: entry.keys } : {}),
        ...(entry.tools ? { tools: entry.tools } : {}),
        disk,
        folder: false,
        entered: true,
      });
      carried.push({ id: entry.id, settings: own, path, name: shown });
      continue;
    }
    const theirs = settingsPath(path);
    if (!listed.own || 'error' in listed.own) {
      errors.push({
        code: 'unreadable-settings',
        message: listed.own
          ? `${theirs} cannot be read. ${listed.own.error}`
          : `${path} is entered as an element and has no ${SETTINGS_FILE}.`,
        paths: [theirs],
        itemId: entry.id,
      });
      items.push({ id: entry.id, name: disk, kind: '', disk, folder: true, entered: true });
      carried.push({ id: entry.id, settings: own, path, name: disk });
      continue;
    }
    const child = listed.own.settings;
    if (child.id !== entry.id) {
      errors.push({
        code: 'id-mismatch',
        message: `${own} enters ${path} with the id ${entry.id}, and ${theirs} gives it ${child.id}.`,
        paths: [own, theirs],
        itemId: entry.id,
      });
    }
    items.push({
      id: entry.id,
      name: child.name,
      kind: child.kind,
      icon: child.icon,
      colour: child.colour,
      disk,
      folder: true,
      entered: true,
      own: child,
    });
    carried.push({ id: entry.id, settings: own, path, name: child.name });
  }

  /* a folder with an .adp that nobody listed is an element all the same */
  const loose: Found[] = [];
  const files: Found[] = [];
  const beside: string[] = [];
  for (const listed of listing) {
    if (used.has(listed.name)) {
      continue;
    }
    const path = join(folder, listed.name);
    if (listed.folder) {
      if (!listed.own) {
        continue;
      }
      if ('error' in listed.own) {
        errors.push({
          code: 'unreadable-settings',
          message: `${settingsPath(path)} cannot be read. ${listed.own.error}`,
          paths: [settingsPath(path)],
        });
        continue;
      }
      const child = listed.own.settings;
      loose.push({
        id: child.id,
        name: child.name,
        kind: child.kind,
        icon: child.icon,
        colour: child.colour,
        disk: listed.name,
        folder: true,
        entered: true,
        own: child,
      });
      carried.push({ id: child.id, settings: settingsPath(path), path, name: child.name });
      continue;
    }
    const fits = isOfFolder(listed.name) || kept.has(listed.name) ? [] : kindsByEnding(listed.name, kinds, taken);
    if (!fits.length) {
      beside.push(listed.name);
      continue;
    }
    /* an .adp of its own that nobody entered is an element by the id it holds, as a folder with an .adp is, of the
       kind it names; one that names no kind the level takes that is kept this way is a file beside the elements, and
       an error where it cannot be read */
    if (isAdpDocument(listed.name)) {
      const read = listed.document;
      if (read && !('error' in read) && fits.some(kind => typeOf(kind.type) === typeOf(read.identity.kind))) {
        const { identity } = read;
        loose.push({
          id: identity.id,
          name: identity.name,
          kind: identity.kind,
          icon: identity.icon,
          colour: identity.colour,
          disk: listed.name,
          folder: false,
          entered: true,
          adp: true,
        });
        carried.push({ id: identity.id, settings: path, path, name: identity.name });
        continue;
      }
      if (read && 'error' in read) {
        errors.push({
          code: 'unreadable-settings',
          message: `${path} cannot be read. ${read.error}`,
          paths: [path],
          asText: true,
        });
      }
      beside.push(listed.name);
      continue;
    }
    const [kind] = fits;
    if (fits.length > 1) {
      beside.push(listed.name);
      continue;
    }
    files.push({
      id: shortGuidOf(path),
      name: listed.name.slice(0, -endingOf(listed.name, kind).length),
      kind: kind.type,
      disk: listed.name,
      folder: false,
      entered: false,
    });
  }
  items.push(...loose.sort(byName), ...files.sort(byName));

  /* a name the form refuses, found on disk; of the names that differ only in their capitals, the first by name is
     the one that stays */
  const first = new Map<string, string>();
  for (const { name } of listing) {
    const folded = foldedName(name);
    const other = first.get(folded);
    if (other === undefined || name < other) {
      first.set(folded, name);
    }
  }
  for (const listed of listing) {
    const refused =
      refusedName(listed.name) ??
      (first.get(foldedName(listed.name)) !== listed.name
        ? `"${listed.name}" differs from another name in the folder only in its capitals.`
        : undefined);
    if (refused) {
      errors.push({
        code: 'name',
        message: `${join(folder, listed.name)}: ${refused}`,
        paths: [join(folder, listed.name)],
        itemId: items.find(item => item.disk === listed.name)?.id,
      });
    }
  }
  /* a kind no tool here knows, or a newer version of one than the tool */
  const known = kinds.map(kind => kind.type);
  for (const item of items) {
    const wrong = item.kind ? kindError(item.kind, known, join(folder, item.disk), item.id) : undefined;
    if (wrong) {
      errors.push(wrong);
    }
  }
  return { items, files: beside.sort(textOrder), errors, carried };
}
