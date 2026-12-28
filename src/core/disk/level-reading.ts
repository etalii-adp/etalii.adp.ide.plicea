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
import { type Found, type KindOnDisk, type Level, type Listed, endingOf, kindsByEnding } from './level';
import { foldedName, refusedName } from './names';
import type { DocumentIdentity, Entry, Settings } from '../platform/adp-file';
import { toolOf as typeOf } from '../platform/kind';
import { textOrder } from '../platform/texts/order';

/* the files a folder has beside its elements that are never an element */
const OWN = new Set([SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE, '.gitignore', '.gitattributes']);
/* and those that are about the folder itself, as the .dependencies.adp a tool keeps of it, with that tool here or not */
const isOfFolder = (name: string): boolean => OWN.has(name) || (name.startsWith('.') && isAdpDocument(name));
const byName = (a: { disk: string }, b: { disk: string }): number => (a.disk < b.disk ? -1 : a.disk > b.disk ? 1 : 0);

/* a document that is an .adp of its own holds its name, kind, icon and colour itself, as a folder's own .adp does */
const documentFound = (id: string, identity: DocumentIdentity, disk: string): Found => ({
  id,
  name: identity.name,
  kind: identity.kind,
  icon: identity.icon,
  colour: identity.colour,
  disk,
  folder: false,
  entered: true,
  adp: true,
});
const folderFound = (id: string, own: Settings, disk: string): Found => ({
  id,
  name: own.name,
  kind: own.kind,
  icon: own.icon,
  colour: own.colour,
  disk,
  folder: true,
  entered: true,
  own,
});

/* by name, so that a folder of ten thousand files is read in one pass (SC-013); the first of a name is the one */
function namedOf(listing: readonly Listed[]): Map<string, Listed> {
  const named = new Map<string, Listed>();
  for (const listed of listing) {
    if (!named.has(listed.name)) {
      named.set(listed.name, listed);
    }
  }
  return named;
}
/* of the names that differ only in their capitals, the first by name: the one that stays */
function firstOf(listing: readonly Listed[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const { name } of listing) {
    const folded = foldedName(name);
    const other = first.get(folded);
    if (other === undefined || name < other) {
      first.set(folded, name);
    }
  }
  return first;
}

/* One reading of a level: it is gone through once, entered children first, and holds what was found until then. */
class LevelReading {
  private readonly items: Found[] = [];
  private readonly errors: DiskError[] = [];
  private readonly carried: Carried[] = [];
  /* what nobody listed and is an element all the same, and the files nobody entered that a kind takes */
  private readonly loose: Found[] = [];
  private readonly files: Found[] = [];
  private readonly beside: string[] = [];
  /* the names on disk the .adp enters */
  private readonly used = new Set<string>();
  private readonly own: string;
  private readonly named: ReadonlyMap<string, Listed>;
  /* the files of a kind kept as the files of a folder, named after the folder where its kind says so */
  private readonly kept: ReadonlySet<string>;
  private readonly taken: readonly string[] | undefined;
  private readonly folder: string;
  private readonly settings: Settings;
  private readonly listing: readonly Listed[];
  private readonly kinds: readonly KindOnDisk[];

  constructor(
    folder: string,
    settings: Settings,
    listing: readonly Listed[],
    kinds: readonly KindOnDisk[],
    takes: readonly string[] | undefined,
    called: string,
  ) {
    this.folder = folder;
    this.settings = settings;
    this.listing = listing;
    this.kinds = kinds;
    this.own = settingsPath(folder);
    this.named = namedOf(listing);
    const self = this.kindOf(settings.kind);
    this.kept = new Set(keptNames(self?.storedFiles ?? [], called));
    this.taken =
      takes ??
      (self?.storedFiles.length
        ? kinds.filter(kind => self.takes?.includes(kind.name)).map(kind => typeOf(kind.type))
        : undefined);
  }

  read(): Level {
    for (const entry of this.settings.children) {
      this.enter(entry);
    }
    for (const listed of this.listing) {
      if (!this.used.has(listed.name)) {
        this.find(listed);
      }
    }
    this.items.push(...this.loose.sort(byName), ...this.files.sort(byName));
    this.checkNames();
    this.checkKinds();
    return { items: this.items, files: this.beside.sort(textOrder), errors: this.errors, carried: this.carried };
  }

  private kindOf(type: string): KindOnDisk | undefined {
    return this.kinds.find(kind => typeOf(kind.type) === typeOf(type));
  }

  /* ------------------------------------------------------------------------------------------ what is entered */

  private enter(entry: Entry): void {
    const disk = entry.folder ?? entry.file ?? '';
    const listed = this.named.get(disk);
    if (!listed || listed.folder !== !!entry.folder) {
      this.errors.push({
        code: 'gone',
        message: `"${entry.name ?? disk}" is entered in ${this.own || SETTINGS_FILE} and its ${entry.folder ? 'folder' : 'file'}, ${join(this.folder, disk)}, is not there.`,
        paths: [this.own],
        itemId: entry.id,
      });
      return;
    }
    this.used.add(disk);
    if (!entry.file) {
      this.enterFolder(entry.id, disk, listed);
    } else if (entry.name === undefined) {
      this.enterDocument(entry.id, disk, listed);
    } else {
      this.enterFile(entry, disk);
    }
  }
  /* an element the .adp of this level enters */
  private add(item: Found): void {
    this.items.push(item);
    this.carried.push({ id: item.id, settings: this.own, path: join(this.folder, item.disk), name: item.name });
  }
  private enterFile(entry: Entry, disk: string): void {
    this.add({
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
  }
  private enterDocument(id: string, disk: string, listed: Listed): void {
    const path = join(this.folder, disk);
    const read = this.documentOf(listed);
    if ('error' in read) {
      this.errors.push({
        code: 'unreadable-settings',
        message: `${path} cannot be read. ${read.error}`,
        paths: [path],
        itemId: id,
        asText: true,
      });
      this.add({ id, name: disk, kind: '', disk, folder: false, entered: true, adp: true });
      return;
    }
    const { identity } = read;
    if (identity.id !== id) {
      this.errors.push({
        code: 'id-mismatch',
        message: `${this.own} enters ${path} with the id ${id}, and ${path} gives it ${identity.id}.`,
        paths: [this.own, path],
        itemId: id,
        asText: true,
      });
    }
    this.add(documentFound(id, identity, disk));
  }
  /* what a document that is an .adp of its own read as, where its kind is one that is kept so */
  private documentOf(listed: Listed): NonNullable<Listed['document']> {
    const read = listed.document;
    if (!read) {
      return { error: 'Nothing read it.' };
    }
    if ('error' in read) {
      return read;
    }
    const kind = this.kindOf(read.identity.kind);
    return kind && !isOwnAdp(kind)
      ? { error: `It names the kind ${read.identity.kind}, which is not kept as an ${SETTINGS_FILE} of its own.` }
      : read;
  }
  private enterFolder(id: string, disk: string, listed: Listed): void {
    const path = join(this.folder, disk);
    const theirs = settingsPath(path);
    if (!listed.own || 'error' in listed.own) {
      this.errors.push({
        code: 'unreadable-settings',
        message: listed.own
          ? `${theirs} cannot be read. ${listed.own.error}`
          : `${path} is entered as an element and has no ${SETTINGS_FILE}.`,
        paths: [theirs],
        itemId: id,
      });
      this.add({ id, name: disk, kind: '', disk, folder: true, entered: true });
      return;
    }
    const child = listed.own.settings;
    if (child.id !== id) {
      this.errors.push({
        code: 'id-mismatch',
        message: `${this.own} enters ${path} with the id ${id}, and ${theirs} gives it ${child.id}.`,
        paths: [this.own, theirs],
        itemId: id,
      });
    }
    this.add(folderFound(id, child, disk));
  }

  /* ------------------------------------------------------------------------------------- what nobody entered */

  private find(listed: Listed): void {
    if (listed.folder) {
      this.findFolder(listed);
      return;
    }
    const fits =
      isOfFolder(listed.name) || this.kept.has(listed.name) ? [] : kindsByEnding(listed.name, this.kinds, this.taken);
    if (!fits.length) {
      this.beside.push(listed.name);
    } else if (isAdpDocument(listed.name)) {
      this.findDocument(listed, fits);
    } else {
      this.findFile(listed.name, fits);
    }
  }
  /* an element by the id its own .adp holds, though nobody listed it */
  private addLoose(item: Found, settings: string): void {
    this.loose.push(item);
    this.carried.push({ id: item.id, settings, path: join(this.folder, item.disk), name: item.name });
  }
  /* a folder with an .adp that nobody listed is an element all the same */
  private findFolder(listed: Listed): void {
    if (!listed.own) {
      return;
    }
    const theirs = settingsPath(join(this.folder, listed.name));
    if ('error' in listed.own) {
      this.errors.push({
        code: 'unreadable-settings',
        message: `${theirs} cannot be read. ${listed.own.error}`,
        paths: [theirs],
      });
      return;
    }
    const child = listed.own.settings;
    this.addLoose(folderFound(child.id, child, listed.name), theirs);
  }
  /* an .adp of its own that nobody entered is an element by the id it holds, as a folder with an .adp is, of the kind
     it names; one that names no kind the level takes that is kept this way is a file beside the elements, and an error
     where it cannot be read */
  private findDocument(listed: Listed, fits: readonly KindOnDisk[]): void {
    const path = join(this.folder, listed.name);
    const read = listed.document;
    if (read && 'error' in read) {
      this.errors.push({
        code: 'unreadable-settings',
        message: `${path} cannot be read. ${read.error}`,
        paths: [path],
        asText: true,
      });
    } else if (read && fits.some(kind => typeOf(kind.type) === typeOf(read.identity.kind))) {
      this.addLoose(documentFound(read.identity.id, read.identity, listed.name), path);
      return;
    }
    this.beside.push(listed.name);
  }
  /* a file with the ending of one kind is an element of that kind; where more than one fits it says no kind */
  private findFile(name: string, fits: readonly KindOnDisk[]): void {
    const [kind] = fits;
    if (!kind || fits.length > 1) {
      this.beside.push(name);
      return;
    }
    this.files.push({
      id: shortGuidOf(join(this.folder, name)),
      name: name.slice(0, -endingOf(name, kind).length),
      kind: kind.type,
      disk: name,
      folder: false,
      entered: false,
    });
  }

  /* --------------------------------------------------------------------------------- what is wrong with either */

  /* a name the form refuses, found on disk, and one that differs from another only in its capitals */
  private checkNames(): void {
    const first = firstOf(this.listing);
    for (const { name } of this.listing) {
      const refused =
        refusedName(name) ??
        (first.get(foldedName(name)) !== name
          ? `"${name}" differs from another name in the folder only in its capitals.`
          : undefined);
      if (refused) {
        const path = join(this.folder, name);
        this.errors.push({
          code: 'name',
          message: `${path}: ${refused}`,
          paths: [path],
          itemId: this.items.find(item => item.disk === name)?.id,
        });
      }
    }
  }
  /* a kind no tool here knows, or a newer version of one than the tool */
  private checkKinds(): void {
    const known = this.kinds.map(kind => kind.type);
    for (const item of this.items) {
      const wrong = item.kind ? kindError(item.kind, known, join(this.folder, item.disk), item.id) : undefined;
      if (wrong) {
        this.errors.push(wrong);
      }
    }
  }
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
  return new LevelReading(folder, settings, listing, kinds, takes, called).read();
}
