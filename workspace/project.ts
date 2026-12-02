/* A project that is a folder in a clone (research R5, R6, R11): where it is, and its hierarchy read from disk a level at
   a time with the reader every program uses (src/storage/disk/). A level is read when it is asked for and kept; the
   whole project is read in the background for what spans it, the ids two elements carry and the errors of its files,
   and none of that is sent to a page. When a folder changed it is read again, and what differs is handed back to be
   told. Nothing here writes: opening and browsing a project leave every file as it was (FR-012), and what changes a
   file is a command (write.ts). */
import type { Stats } from 'node:fs';
import { open, readFile, stat } from 'node:fs/promises';
import { dirname, join as onDisk, relative, resolve, sep } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { Refused } from '../src/storage/backend';
import {
  conflictError,
  duplicateIds,
  hasConflictMarkers,
  join,
  settingsPath,
  userSettingsPath,
  type Carried,
  type DiskError,
} from '../src/storage/disk/errors';
import { isPlainFile, readLevel, type Found, type KindOnDisk, type Listed } from '../src/storage/disk/level';
import { takenBy } from '../src/storage/disk/project';
import { ATTRIBUTES_FILE, IGNORE_FILE, rootWarnings } from '../src/storage/disk/root-files';
import {
  isFlow,
  isNote,
  isPlace,
  readSettings,
  readUserSettings,
  type Read,
  type Settings,
  type UserSettings,
} from '../src/storage/disk/settings';
import type { CatalogueSnapshot, Kind } from '../src/storage/gen/adp/storage/v1/catalogue_pb';
import { ViewMode, type LevelSchema } from '../src/storage/gen/adp/storage/v1/levels_pb';
import type { ItemSchema } from '../src/storage/gen/adp/storage/v1/solution_pb';
import { shortGuidOf } from '../src/storage/ids';
import { diskOf, PREVIEW_FILE, SETTINGS_FILE, USER_SETTINGS_FILE } from '../src/storage/rules';
import { Roots, type Entry } from './paths';
import * as text from './text';

export type ItemInit = MessageInitShape<typeof ItemSchema>;
export type LevelInit = MessageInitShape<typeof LevelSchema>;

const typeOf = (kind: string): string => kind.replace(/@.*$/, '');
/* how many files of a level are looked at at the same time when the whole project is read */
const SIDE_BY_SIDE = 32;
/* a project of more elements than this is shown before all of its files were looked at */
const LOOKED_AT_ONCE = 2000;
/* the kind the .adp of a link is of, and of a project's root folder */
export const LINK = 'adp/structure-link';
export const SOLUTION = 'adp/structure-solution';

/* ---- where a project is ---------------------------------------------------------------------------------------- */

const textOf = async (file: string): Promise<string | null> => {
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
};

/* the folder of the clone a folder is in: the nearest folder above it, or itself, that holds git's own */
export async function repositoryOf(folder: string): Promise<string | null> {
  for (let at = folder; ; at = dirname(at)) {
    if (await stat(onDisk(at, '.git')).catch(() => null)) return at;
    if (dirname(at) === at) return null;
  }
}
/* where git keeps its own of a clone; a worktree has a file that says where that is */
async function gitFolderOf(repository: string): Promise<string> {
  const git = onDisk(repository, '.git');
  const pointer = (await stat(git).catch(() => null))?.isFile() ? await textOf(git) : null;
  const elsewhere = pointer?.match(/^gitdir: (.+)$/m)?.[1].trim();
  return elsewhere ? resolve(repository, elsewhere) : git;
}
/* the commit an object that is a tag with a message names; nothing where the object is no such tag, or is packed */
async function peeled(git: string, hash: string): Promise<string | undefined> {
  try {
    const object = inflateSync(await readFile(onDisk(git, 'objects', hash.slice(0, 2), hash.slice(2)))).toString();
    return /^tag \d+\0object ([0-9a-f]{40,64})\n/.exec(object)?.[1];
  } catch {
    return undefined;
  }
}
/* the tags of a clone by the commit each stands at, read from what git keeps of them */
async function tagsOf(git: string): Promise<Map<string, string>> {
  const byCommit = new Map<string, string>();
  const packed = (await textOf(onDisk(git, 'packed-refs'))) ?? '';
  let last = '';
  for (const line of packed.split('\n')) {
    const named = /^([0-9a-f]{40,64}) refs\/tags\/(.+)$/.exec(line);
    if (named) {
      byCommit.set(named[1], (last = named[2]));
      continue;
    }
    /* the line after a tag with a message says the commit it names */
    const commit = /^\^([0-9a-f]{40,64})$/.exec(line);
    if (commit && last) byCommit.set(commit[1], last);
    last = '';
  }
  const roots = await Roots.of(onDisk(git, 'refs', 'tags'));
  const loose = async (folder: string, prefix: string): Promise<void> => {
    for (const entry of await roots.list(folder).catch(() => [])) {
      if (entry.folder) await loose(onDisk(folder, entry.name), prefix + entry.name + '/');
      else {
        const hash = (await textOf(onDisk(folder, entry.name)))?.trim() ?? '';
        if (!/^[0-9a-f]{40,64}$/.test(hash)) continue;
        byCommit.set((await peeled(git, hash)) ?? hash, prefix + entry.name);
      }
    }
  };
  await loose(onDisk(git, 'refs', 'tags'), '');
  return byCommit;
}
/* The branch that is checked out in a clone; where none is, the tag the commit carries, or else the first seven digits
   of the commit. It is read from what git keeps of it: git itself is not run to list a project. */
export async function refOf(repository: string): Promise<string> {
  const git = await gitFolderOf(repository);
  const head = (await textOf(onDisk(git, 'HEAD')))?.trim() ?? '';
  if (head.startsWith('ref: ')) return head.slice(5).replace(/^refs\/heads\//, '');
  /* a worktree's tags are those of the clone it is of */
  const common = (await textOf(onDisk(git, 'commondir')))?.trim();
  const tags = await tagsOf(common ? resolve(git, common) : git);
  return tags.get(head) ?? head.slice(0, 7);
}

/* what names a project (FR-006): the folder of its clone, the branch or tag that is checked out there, and its root
   folder in it, with / between its folders */
export interface Where {
  repository: string;
  ref: string;
  root: string;
}
/* where a folder is: in the clone it is in, or in itself where it is in none */
export async function whereOf(folder: string): Promise<Where> {
  const repository = (await repositoryOf(folder)) ?? folder;
  return { repository, ref: await refOf(repository), root: relative(repository, folder).split(sep).join('/') };
}

/* ---- its hierarchy --------------------------------------------------------------------------------------------- */

/* what a folder element holds, as its files give it */
export interface Held {
  settings: Settings;
  user?: UserSettings;
  children: Node[];
  /* the files beside the elements: the ones that are entered as plain files, then the others by name; one in a folder
     that is no element by its path from here */
  files: string[];
  errors: DiskError[];
  carried: Carried[];
  /* the size and the moment of the files beside the elements, where a folder was read again as a whole */
  beside?: string;
}
/* an element of the project */
export interface Node {
  id: string;
  /* where it is, from the project's root folder; empty for the root */
  path: string;
  parent?: Node;
  found: Found;
  /* what it holds, once its level was read */
  held?: Held;
  /* what is wrong with its own file, once that was read: a conflict, or a document that is not text */
  wrong?: DiskError;
  /* true for a link in the file system that leads out of the project: it is listed, and never read */
  out?: boolean;
  /* the size and the moment of its file when that was read */
  seen?: string;
  /* the item as it was last made of this, to tell what changed */
  made?: string;
}
/* what differs after folders were read again */
export interface Differences {
  /* the elements that are new or read differently, and the ones that are gone, of which only the top is named */
  upserted: Node[];
  removed: Node[];
  /* the elements whose own file may hold other text now */
  stale: Node[];
  /* true where a file beside the elements changed, which no id names */
  files: boolean;
  /* true where the settings of a level, or what is wrong, may be another */
  levels: boolean;
  errors: boolean;
}

const VIEW = { files: ViewMode.FILES, logical: ViewMode.LOGICAL } as const;
/* the files a folder has for itself, which are never listed beside its elements */
const OWN = new Set([SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE]);
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export class DiskProject {
  readonly roots: Roots;
  private readonly kinds: readonly KindOnDisk[];
  private readonly byType: Map<string, Kind>;
  private readonly byName: Map<string, Kind>;
  private readonly defaults: string[];
  private readonly byId = new Map<string, Node>();
  /* the settings files that hold the markers of a conflict */
  private readonly conflicted = new Set<string>();
  private rootErrors: DiskError[] = [];
  /* what the root folder's own files lack, in words */
  private lacking: string[] = [];
  /* what happened to the project's files that the person did not do, in words: a change that was taken back */
  readonly notices: string[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  private scanned?: Promise<void>;
  private levelsOnce?: Promise<void>;
  private known = '';
  root!: Node;

  private constructor(
    readonly id: string,
    /* the project's root folder, as it really is */
    readonly folder: string,
    readonly where: Where,
    catalogue: CatalogueSnapshot,
    roots: Roots,
  ) {
    this.roots = roots;
    this.kinds = catalogue.kinds;
    this.byType = new Map(catalogue.kinds.map(kind => [typeOf(kind.type), kind]));
    this.byName = new Map(catalogue.kinds.map(kind => [kind.name, kind]));
    this.defaults = catalogue.defaultAccepts.flatMap(name => {
      const kind = this.byName.get(name);
      return kind ? [typeOf(kind.type)] : [];
    });
  }

  /* Opens the project a folder is. Refused where the folder has no .adp of a solution that can be read. */
  static async open(id: string, folder: string, catalogue: CatalogueSnapshot): Promise<DiskProject> {
    const roots = await Roots.of(folder);
    const real = await roots.resolve(folder, '');
    const project = new DiskProject(id, real, await whereOf(real), catalogue, roots);
    const own = await project.settingsAt('');
    if (!own || 'error' in own || typeOf(own.settings.kind) !== SOLUTION)
      throw new Refused(
        'no-project',
        `${real} holds no project: ${!own ? `it has no ${SETTINGS_FILE} file` : 'error' in own ? `its ${SETTINGS_FILE} file cannot be read. ${own.error}` : `its ${SETTINGS_FILE} file is not that of a solution`}.`,
      );
    project.root = project.rootOf(own.settings);
    project.byId.set(project.root.id, project.root);
    return project;
  }

  /* ---- reading ------------------------------------------------------------------------------------------------- */

  /* one thing at a time: a level is not read while the same level is read again for a change */
  private alone<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }
  /* where a path from the project's root is on the computer; refused where it leads out of the project */
  absolute(path: string): Promise<string> {
    return this.roots.resolve(this.folder, path);
  }
  private rootOf(settings: Settings): Node {
    const found: Found = {
      id: settings.id,
      name: settings.name,
      kind: settings.kind,
      disk: '',
      folder: true,
      entered: true,
      own: settings,
    };
    if (settings.icon) found.icon = settings.icon;
    return { id: settings.id, path: '', found };
  }
  /* the .adp of a folder as it reads; nothing where the folder has none */
  private async settingsAt(folder: string): Promise<Read<Settings> | undefined> {
    const path = settingsPath(folder);
    let read: string;
    try {
      read = await readFile(await this.absolute(path), 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
      return { error: error instanceof Refused ? error.message : `It cannot be opened (${code ?? 'unknown'}).` };
    }
    if (hasConflictMarkers(read)) this.conflicted.add(path);
    else this.conflicted.delete(path);
    return readSettings(read);
  }
  /* the level of a folder element, read from disk; was is the level as it was read before, whose elements stay the
     ones they were where they are still there */
  private async read(node: Node, was?: Held): Promise<Held> {
    const settings = node.found.own!;
    const errors: DiskError[] = [];
    const entries = await this.listed(node.path);
    const out = new Set(entries.filter(entry => entry.leadsOut).map(entry => entry.name));
    const loose: string[] = [];
    const listing: Listed[] = [];
    for (const entry of entries.sort((a, b) => byText(a.name, b.name))) {
      /* git's own is never part of a project */
      if (entry.name === '.git') continue;
      if (!entry.folder) {
        listing.push({ name: entry.name, folder: false });
        continue;
      }
      const own = await this.settingsAt(join(node.path, entry.name));
      listing.push(own ? { name: entry.name, folder: true, own } : { name: entry.name, folder: true });
      /* a folder that is no element: its files are files beside the elements of this level */
      if (!own) await this.loose(join(node.path, entry.name), entry.name, loose);
    }
    const level = readLevel(node.path, settings, listing, this.kinds, takenBy(settings, this.kinds, this.defaults));
    errors.push(...level.errors);

    let user: UserSettings | undefined;
    const userPath = userSettingsPath(node.path);
    const kept = entries.some(entry => entry.name === USER_SETTINGS_FILE && !entry.folder && !entry.leadsOut)
      ? await textOf(await this.absolute(userPath))
      : null;
    if (kept !== null) {
      const read = readUserSettings(kept);
      if (hasConflictMarkers(kept)) errors.push(conflictError(userPath));
      else if ('error' in read)
        errors.push({
          code: 'unreadable-settings',
          message: `${userPath} cannot be read. ${read.error}`,
          paths: [userPath],
        });
      else user = read.settings;
    }

    const before = new Map((was?.children ?? []).map(child => [child.path, child]));
    const children: Node[] = [];
    for (const found of level.items) {
      if (isPlainFile(found)) continue;
      const path = join(node.path, found.disk);
      /* An id that another element carries already is an error, and this one goes by an id made from its path. An
         element that is no longer where it was has been moved here, and keeps its id. */
      let taken = this.byId.get(found.id);
      if (taken && taken.path !== path && !(await this.there(taken.path))) {
        this.forget(taken);
        taken = undefined;
      }
      const id = taken && taken.path !== path ? shortGuidOf('twice\n' + path) : found.id;
      const same = before.get(path);
      const child: Node = same?.id === id ? same : { id, path, found };
      child.parent = node;
      child.found = found;
      child.out = out.has(found.disk);
      if (child.out)
        child.wrong = {
          code: 'unreadable-document',
          message: `${path} is a link in the file system that leads out of the project, and is not read.`,
          paths: [path],
          itemId: id,
        };
      this.byId.set(id, child);
      children.push(child);
    }
    const plain = level.items.filter(isPlainFile).map(found => found.disk);
    return {
      settings,
      user,
      children,
      files: [...plain, ...level.files.filter(name => !OWN.has(name)), ...loose.sort(byText)],
      errors,
      carried: level.carried,
    };
  }
  /* what the system says of a path from the project's root; nothing where it is not there, or is no path of a
     project */
  private async about(path: string): Promise<Stats | null> {
    try {
      return await stat(await this.absolute(path));
    } catch {
      return null;
    }
  }
  private async there(path: string): Promise<boolean> {
    return !!(await this.about(path));
  }
  /* what a folder holds; nothing where it is gone, or is no path of a project */
  private async listed(path: string): Promise<Entry[]> {
    try {
      return await this.roots.list(await this.absolute(path));
    } catch {
      return [];
    }
  }
  /* every file under a folder that is no element, by its path from the level it is beside */
  private async loose(folder: string, under: string, into: string[]): Promise<void> {
    for (const entry of await this.listed(folder)) {
      if (entry.name === '.git') continue;
      if (entry.folder) await this.loose(join(folder, entry.name), join(under, entry.name), into);
      else into.push(join(under, entry.name));
    }
  }
  /* the size and the moment of the files a level has beside its elements, and of its own settings */
  private async beside(node: Node): Promise<string> {
    const seen: string[] = [];
    for (const name of [SETTINGS_FILE, USER_SETTINGS_FILE, ...(node.held?.files ?? []).slice(0, 500)]) {
      const about = await this.about(join(node.path, name));
      seen.push(about ? `${name}/${about.size}/${about.mtimeMs}` : name);
    }
    return seen.join('\n');
  }
  /* whether an element holds a level that is read from its own folder: a link holds what another folder has */
  private levelled(node: Node): boolean {
    return node.found.folder && !!node.found.own && typeOf(node.found.own.kind) !== LINK;
  }
  private async heldOf(node: Node): Promise<Held | undefined> {
    if (!this.levelled(node)) return undefined;
    return (node.held ??= await this.read(node));
  }
  /* what is wrong with an element's own file: it holds a conflict, or it is not text */
  private async check(node: Node, folder?: string): Promise<void> {
    if (node.found.folder || node.out) return;
    let file: string;
    try {
      /* a file that was listed in a folder of the project and leads nowhere else is where its folder is */
      file = folder && !/[\\/]/.test(node.found.disk) ? join(folder, node.found.disk) : await this.absolute(node.path);
    } catch {
      return;
    }
    /* the file is opened once for what the system says of it and for what it holds */
    const opened = await open(file).catch(() => null);
    let read: ReturnType<typeof text.read>;
    try {
      const about = await opened?.stat();
      const seen = about?.isFile() ? `${about.size}/${about.mtimeMs}` : '';
      if (seen === node.seen) return;
      node.seen = seen;
      node.wrong = undefined;
      if (!opened || !about?.isFile() || text.tooLarge(about.size)) return;
      const bytes = new Uint8Array(about.size);
      const { bytesRead } = await opened.read(bytes, 0, about.size, 0);
      read = text.read(bytes.subarray(0, bytesRead));
    } catch {
      return;
    } finally {
      await opened?.close();
    }
    if ('notText' in read)
      node.wrong = {
        code: 'unreadable-document',
        message: `${node.path} cannot be read. ${read.notText}`,
        paths: [node.path],
        itemId: node.id,
      };
    else if (hasConflictMarkers(read.text)) node.wrong = conflictError(node.path, node.id);
  }
  /* Reads an element and everything under it. The files of a level are looked at side by side, a few at a time: each
     is a question or two to the system, and a folder of ten thousand of them is read in the time the system takes to
     answer, not in the time it takes to ask one after the other (SC-013). */
  private async deepFiles(node: Node): Promise<void> {
    await this.alone(() => this.check(node));
    const children = node.held?.children ?? [];
    const files = children.filter(child => !child.found.folder);
    const folder = files.length ? await this.absolute(node.path).catch(() => undefined) : undefined;
    for (let from = 0; from < files.length; from += SIDE_BY_SIDE)
      await this.alone(() => Promise.all(files.slice(from, from + SIDE_BY_SIDE).map(file => this.check(file, folder))));
    for (const child of children) if (child.found.folder) await this.deepFiles(child);
  }
  /* reads the level of an element and of every element under it */
  private async deepLevels(node: Node): Promise<void> {
    await this.alone(() => this.heldOf(node));
    for (const child of node.held?.children ?? []) if (child.found.folder) await this.deepLevels(child);
  }
  /* The levels of the whole project, read once in the background: a folder each, and no file of an element. What
     spans a project and is said by its settings waits for it: an id two elements carry, the settings of every level,
     an element by its id that no level named yet. */
  levelsRead(): Promise<void> {
    return (this.levelsOnce ??= this.deepLevels(this.root).then(() => this.lacks()));
  }
  /* The whole project, read once in the background: its levels, and then every file of an element, for what is wrong
     in it. */
  whole(): Promise<void> {
    return (this.scanned ??= this.levelsRead()
      .then(() => this.deepFiles(this.root))
      .then(() => {
        this.known = this.wrong();
      }));
  }
  /* true for a project with so many files that looking at all of them takes longer than anybody waits for a page */
  large(): boolean {
    return this.byId.size > LOOKED_AT_ONCE;
  }
  /* What a page waits for before it shows what is wrong in a project: its levels, and its files where they are looked
     at in a moment. Of a large project the files are looked at while the page shows, and what is wrong in them is
     told when they were (SC-013). */
  async ready(): Promise<void> {
    await this.levelsRead();
    if (!this.large()) await this.whole();
  }
  /* reads what git is told of the project's files in its root folder, and says what that lacks */
  private async lacks(): Promise<void> {
    const read = async (name: string): Promise<string | undefined> => {
      try {
        return await readFile(await this.absolute(name), 'utf8');
      } catch {
        return undefined;
      }
    };
    this.lacking = rootWarnings(await read(IGNORE_FILE), await read(ATTRIBUTES_FILE));
  }
  /* What the root folder lacks for git: nothing is written for it, and nothing is disabled by it. Each is said of the
     file it is about. */
  warnings(): { message: string; path: string }[] {
    return this.lacking.map(message => ({ message, path: message.split(' ')[0] }));
  }
  /* everything that is wrong, as one text: another whenever what is wrong is */
  private wrong(): string {
    return JSON.stringify([this.errors(), this.lacking]);
  }

  /* ---- what is read ---------------------------------------------------------------------------------------------- */

  node(id: string): Node | undefined {
    return this.byId.get(id);
  }
  /* an element by where it is, from the project's root folder, as far as its levels were read */
  at(path: string): Node | undefined {
    let node: Node | undefined = this.root;
    if (!path) return node;
    const parts = path.split('/');
    for (let depth = 1; node && depth <= parts.length; depth++) {
      const to = parts.slice(0, depth).join('/');
      node = node.held?.children.find(child => child.path === to);
    }
    return node;
  }
  /* the elements of a level in their order, read when it was not yet */
  children(node: Node): Promise<Node[]> {
    return this.alone(async () => (await this.heldOf(node))?.children ?? []);
  }
  /* every element, the root first and a level after the element that holds it; whole() has to be over */
  all(): Node[] {
    const under = (node: Node): Node[] => [node, ...(node.held?.children ?? []).flatMap(under)];
    return under(this.root);
  }
  private kindOf(found: Found): Kind | undefined {
    return this.byType.get(typeOf(found.kind));
  }
  /* the kind of an element, where a tool here knows it */
  kind(node: Node): Kind | undefined {
    return this.kindOf(node.found);
  }
  /* a kind by the name the pages call it by */
  kindNamed(name: string): Kind | undefined {
    return this.byName.get(name);
  }
  /* whether an element holds a level that is read from its own folder */
  isLevel(node: Node): boolean {
    return this.levelled(node);
  }
  /* the types of the kinds a level takes: what its .adp says, or else what its kind names, or else what any folder
     takes */
  takes(node: Node): readonly string[] {
    return (node.found.own && takenBy(node.found.own, this.kinds, this.defaults)) ?? this.defaults;
  }
  /* the names a folder of the project holds, of its files and its folders alike */
  async names(path: string): Promise<string[]> {
    return (await this.listed(path)).map(entry => entry.name);
  }

  /* An element as the contract has an item, with the ids of its children; what a connection is sent of it is up to who
     sends it. Its level is read for it, since an item says how many children it has and which files are beside
     them. */
  private async make(node: Node): Promise<ItemInit> {
    const { found } = node;
    const held = await this.heldOf(node);
    const link = found.own && typeOf(found.own.kind) === LINK ? found.own.link : undefined;
    const kind = this.kindOf(found);
    /* a kind no tool here knows shows as a file or as a group, and is an error of the element */
    const shown = kind ?? this.byType.get(found.folder ? 'adp/structure-group' : 'adp/structure-file');
    const element = {
      name: found.name,
      folder: found.folder && !!found.own,
      kept: { suffix: kind?.storedSuffix ?? '', files: kind?.storedFiles ?? [], inside: false },
    };
    const item: ItemInit = {
      id: node.id,
      name: found.name,
      kind: shown?.name ?? '',
      parentId: node.parent?.id ?? '',
      container: !!held && (!kind?.storedFiles.length || held.children.length > 0),
      children: (held?.children ?? []).map(child => child.id),
      childCount: held?.children.length ?? 0,
      icon: found.icon ?? '',
      accepts: (found.own?.accepts ?? []).flatMap(type => this.byType.get(typeOf(type))?.name ?? []),
      file: !node.parent || found.disk === diskOf(element) ? '' : found.disk,
      files: (held?.files ?? []).filter(
        name => !kind?.storedFiles.includes(name) && name !== IGNORE_FILE && name !== ATTRIBUTES_FILE,
      ),
      flows: (held?.settings.canvas ?? []).filter(isFlow).map(flow => ({ fromId: flow.from, toId: flow.to })),
      path: node.path,
      entered: found.entered,
    };
    if (link) item.link = { repository: link.repository, ref: link.ref ?? '', root: link.root ?? '' };
    node.made = JSON.stringify(item);
    return item;
  }
  items(nodes: readonly Node[]): Promise<ItemInit[]> {
    return this.alone(async () => {
      const made: ItemInit[] = [];
      for (const node of nodes) made.push(await this.make(node));
      return made;
    });
  }

  /* the settings of the levels that have one, as the files hold them; whole() has to be over */
  levels(): LevelInit[] {
    const levels: LevelInit[] = [];
    for (const node of this.all()) {
      const held = node.held;
      if (!held) continue;
      const { settings, user } = held;
      const view = user?.view ?? settings.view;
      const showAll = user?.showAllFiles ?? settings.showAllFiles;
      const layout = settings.canvas.filter(isPlace);
      const notes = settings.canvas.filter(isNote);
      if (!view && showAll === undefined && !layout.length && !notes.length && !user?.canvas.length) continue;
      const level: LevelInit = {
        itemId: node.id,
        view: view ? VIEW[view] : ViewMode.UNSPECIFIED,
        layout: layout.map(place => ({ itemId: place.place, x: place.x, y: place.y })),
        ownLayout: (user?.canvas ?? []).map(place => ({ itemId: place.place, x: place.x, y: place.y })),
        notes: notes.map(note => ({
          id: note.note,
          box: note.box,
          colour: note.colour,
          text: note.text,
          author: note.by,
          addedAt: note.at,
        })),
      };
      if (showAll !== undefined) level.showAll = showAll;
      levels.push(level);
    }
    return levels;
  }

  /* What is wrong in the project's files (project-format.md, section 9), as far as they were read; whole() has to be
     over for all of it. A settings file that holds the markers of a conflict is a conflict, not a file that cannot be
     read. */
  errors(): DiskError[] {
    const nodes = this.all();
    const found = [
      ...this.rootErrors,
      ...nodes.flatMap(node => node.held?.errors ?? []),
      ...nodes.flatMap(node => node.wrong ?? []),
      ...duplicateIds([
        { id: this.root.found.id, settings: SETTINGS_FILE, path: '', name: this.root.found.name },
        ...nodes.flatMap(node => node.held?.carried ?? []),
      ]),
    ];
    return found.map(error =>
      error.code === 'unreadable-settings' && this.conflicted.has(error.paths[0])
        ? conflictError(error.paths[0], error.itemId)
        : error,
    );
  }

  /* ---- reading again --------------------------------------------------------------------------------------------- */

  /* the deepest element whose level was read and whose folder holds a path */
  private levelAt(path: string): Node {
    let node = this.root;
    const parts = path.split('/');
    for (let depth = 1; depth < parts.length; depth++) {
      const to = parts.slice(0, depth).join('/');
      const next = node.held?.children.find(child => child.path === to && child.held);
      if (!next) break;
      node = next;
    }
    return node;
  }
  private forget(node: Node): void {
    if (this.byId.get(node.id) === node) this.byId.delete(node.id);
    for (const child of node.held?.children ?? []) this.forget(child);
  }
  /* Reads again the folders that hold the paths that are named, each from the project's root folder, and says what
     differs from what was read before. A path nothing was read of yet changes nothing that anybody was told. */
  refresh(paths: Iterable<string>): Promise<Differences> {
    return this.alone(async () => {
      const differences: Differences = {
        upserted: [],
        removed: [],
        stale: [],
        files: false,
        levels: false,
        errors: false,
      };
      const again = new Set<Node>();
      const touched = new Set<string>();
      const folders = new Set<string>();
      for (const given of paths) {
        /* a folder that is named as a whole: nothing says which of its files changed */
        const whole = given === '.' || given.endsWith('/.');
        const path = whole ? given.slice(0, -1).replace(/\/$/, '') : given;
        if (whole) folders.add(path);
        else touched.add(path);
        const level = (whole ? this.at(path) : undefined) ?? this.levelAt(path);
        again.add(level);
        /* a folder says its own name and kind in its own .adp, and the level above reads that */
        if (level.parent) again.add(level.parent);
      }
      if (!again.size) return differences;

      /* the root's own .adp, which no level above it reads */
      if (again.has(this.root)) {
        const own = await this.settingsAt('');
        if (own && !('error' in own)) {
          this.root.found = { ...this.rootOf(own.settings).found, id: this.root.found.id };
          this.rootErrors =
            own.settings.id === this.root.id
              ? []
              : [
                  {
                    code: 'id-mismatch',
                    message: `${SETTINGS_FILE} gave the project the id ${this.root.id} when it was opened, and gives it ${own.settings.id} now.`,
                    paths: [SETTINGS_FILE],
                    itemId: this.root.id,
                  },
                ];
        } else
          this.rootErrors = [
            {
              code: 'unreadable-settings',
              message: own ? `${SETTINGS_FILE} cannot be read. ${own.error}` : `The folder has no ${SETTINGS_FILE}.`,
              paths: [SETTINGS_FILE],
              itemId: this.root.id,
            },
          ];
      }

      const candidates = new Set<Node>();
      const fresh: Node[] = [];
      /* a level after the one above it, which may have read its settings anew */
      const queue = [...again].sort((a, b) => a.path.length - b.path.length);
      for (let at = 0; at < queue.length; at++) {
        const node = queue[at];
        candidates.add(node);
        if (this.byId.get(node.id) !== node || !node.held) continue;
        if (!this.levelled(node)) {
          /* it holds no level any more: its own .adp is gone, cannot be read, or is a link's now */
          for (const child of node.held.children) {
            differences.removed.push(child);
            this.forget(child);
          }
          node.held = undefined;
          continue;
        }
        const was = node.held;
        const settings = new Map(was.children.map(child => [child, JSON.stringify(child.found.own ?? null)]));
        const now = await this.read(node, was);
        node.held = now;
        const kept = new Set(now.children);
        for (const child of was.children)
          if (!kept.has(child)) {
            differences.removed.push(child);
            this.forget(child);
          }
        /* an element that left one level and is in another under the id it had was moved, and is not gone */
        for (const child of now.children) {
          candidates.add(child);
          if (!settings.has(child)) fresh.push(child);
          else if (child.held && settings.get(child) !== JSON.stringify(child.found.own ?? null) && !again.has(child))
            queue.push(child);
        }
      }
      /* where an element was: a path there that is no element now is of what is gone, and no file beside elements */
      const left = differences.removed.map(node => node.path);
      const gone = (path: string): boolean => left.some(was => path === was || path.startsWith(was + '/'));
      differences.removed = differences.removed.filter(node => !this.byId.has(node.id));

      /* a file that changed: an element's own, whose text may be another, or one beside the elements */
      for (const path of touched) {
        const node = this.at(path);
        if (node && !node.found.folder) {
          const seen = node.seen;
          if (this.scanned) await this.check(node);
          /* a file that was not there before is told as an item, and nobody has it open; one that is as it was
             when it was last looked at holds the text it held */
          if (!fresh.includes(node) && (seen === undefined || node.seen !== seen)) differences.stale.push(node);
        } else if (!node && !gone(path)) {
          differences.files = true;
          /* a kind that is kept as the files of a folder has its document in one of them */
          const cut = path.lastIndexOf('/');
          const owner = this.at(cut < 0 ? '' : path.slice(0, cut));
          if (owner && this.kindOf(owner.found)?.storedFiles.includes(path.slice(cut + 1)))
            differences.stale.push(owner);
        }
      }
      /* of a folder that was read again as a whole, the files are looked at one by one */
      for (const path of folders) {
        const level = this.at(path);
        if (!level?.held) continue;
        for (const child of level.held.children) {
          if (child.found.folder || fresh.includes(child)) continue;
          const seen = child.seen;
          await this.check(child);
          if (seen !== undefined && child.seen !== seen) differences.stale.push(child);
        }
        const beside = await this.beside(level);
        if (level.held.beside !== undefined && level.held.beside !== beside) differences.files = true;
        level.held.beside = beside;
      }
      if (this.scanned)
        for (const node of fresh) {
          await this.heldOf(node);
          await this.check(node);
          const under = [...(node.held?.children ?? [])];
          for (let at = 0; at < under.length; at++) {
            await this.heldOf(under[at]);
            await this.check(under[at]);
            under.push(...(under[at].held?.children ?? []));
          }
        }

      for (const node of candidates) {
        if (this.byId.get(node.id) !== node) continue;
        const before = node.made;
        /* an element nobody was sent is made when somebody asks for it */
        if (before === undefined && !fresh.includes(node)) continue;
        await this.make(node);
        if (node.made !== before) differences.upserted.push(node);
      }
      differences.levels = true;
      if (this.scanned && again.has(this.root)) await this.lacks();
      const wrong = this.wrong();
      differences.errors = wrong !== this.known;
      this.known = wrong;
      return differences;
    });
  }
}
