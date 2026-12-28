/* A project that is a folder in a clone (research R5, R6, R11): where it is, and its hierarchy read from disk a level at
   a time with the reader every program uses (src/core/disk/). A level is read when it is asked for and kept; the
   whole project is read in the background for what spans it, the ids two elements carry and the errors of its files,
   and none of that is sent to a page. When a folder changed it is read again, and what differs is handed back to be
   told. Nothing here writes: opening and browsing a project leave every file as it was (FR-012), and what changes a
   file is a command (write.ts).

   A link is followed when its level is asked for (links.ts): what shows under it is the project in the folder it
   leads to, read as the project itself is (FR-039). What is read from a branch or a tag is never written (FR-040);
   what is read as it is checked out, in the project's own repository or in one beside it, is the person's own, and is
   changed as the project is. A path under a link is a path from the project's root all the same, and is read from the
   folder the link leads to. */
import * as text from './text';
import { type Entry, Roots } from './paths';
import {
  type Differences,
  type Held,
  type ItemInit,
  LINK,
  type LevelInit,
  type Node,
  type ProjectForm,
  SOLUTION,
  leadsToOwn,
  readOnly,
  readThrough,
  toolsAdded,
} from './nodes';
import { type Found, type KindOnDisk, type Listed, isPlainFile } from '../../disk/level';
import { readLevel } from '../../disk/level-reading';
import type { CatalogueSnapshot, Kind } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import {
  type Carried,
  type DiskError,
  conflictError,
  duplicateIds,
  hasConflictMarkers,
  join,
  settingsPath,
  userSettingsPath,
} from '../../disk/errors';
import { type GivingWay, quiet } from '../common/activity';
import { LOOKED_AT_ONCE, MOST_FOUND, OWN, SIDE_BY_SIDE, UNSEARCHED, keptEndings } from './project/looked';
import { FileChecks } from './project/file-checks';
import type { Warning } from './project/findings';
import { itemOf, levelOf } from './project/item';
import { Refresh, type Refreshed } from './project/refresh';
import { type Settles, type Whole, readFilled } from './filled';
import { type Where, textOf, whereOf } from './where';
import type { Links } from './links/links-class';
import { toolOf as typeOf } from '../../platform/kind';
import { Refused } from '../../storage/backend';
import {
  SETTINGS_FILE,
  USER_SETTINGS_FILE,
  isAdpDocument,
  isRegistration,
  keptNames,
} from '../../storage/rules/names-and-paths';
import { ignored } from '../../log';
import { type Followed, NotFollowed, type Place } from './links';
import type { KeptLink, Settings, UserSettings } from '../../platform/adp-file';
import { basename, join as onDisk, sep } from 'node:path';
import { readSettings, readUserSettings } from '../../disk/write-settings';
import { readdir, realpath, stat } from 'node:fs/promises';
import { textOrder } from '../../platform/order';
import type { Read } from '../../disk/pairs-of';
import { settingsFindings } from './settings-checks';
import { type DocumentRead, readDocument } from '../../loader/documents';
import { nth, present } from '../../platform/present';
import { takenBy } from '../../disk/project';
import { shortGuidOf } from '../../storage/ids';
import type { Stats } from 'node:fs';
import { readBytes, readText } from '../../files';
import { folderOf } from '../common/project';
import { ATTRIBUTES_FILE, IGNORE_FILE, rootWarnings } from '../../disk/root-files';
import { FILE_TYPE, GROUP_TYPE } from '../../loader/system';
import '../common/catalogue/entry-keys';

/* whether what a link shows is not what it leads to now: one that reads the same commit is read anew all the same where
   the repository has other branches now */
const outdated = ({ linked }: Node, now: Followed): boolean =>
  linked?.followed?.commit !== now.commit ||
  JSON.stringify(linked.followed.heads) !== JSON.stringify(now.heads) ||
  !!linked.error;

/* A project as it is on disk: its folders, the links it follows, and the items its files hold for each kind. */
export class DiskProject {
  private roots: Roots;
  /* the links that were followed, by where each is from the project's root folder */
  private readonly mounts = new Map<string, Node>();
  private rootedAt = '';
  private kinds: readonly KindOnDisk[] = [];
  private byType = new Map<string, Kind>();
  private byName = new Map<string, Kind>();
  private defaults: string[] = [];
  private readonly byId = new Map<string, Node>();
  /* the settings files that hold the markers of a conflict */
  private readonly conflicted = new Set<string>();
  private rootErrors: DiskError[] = [];
  /* what the root folder's own files lack, in words */
  private lacking: string[] = [];
  /* the root's .gitignore and .gitattributes as they were last read */
  private rootFiles: { ignore?: string | undefined; attributes?: string | undefined } = {};
  /* what happened to the project's files that the person did not do, in words: a change that was taken back */
  readonly notices: string[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  private scanned?: Promise<void>;
  /* Of a large project read in the background, how long its files gave way to what pages asked for; and whether anybody
     waits for them, who is not kept waiting by that */
  private givingWay?: GivingWay;
  private awaited = false;
  private levelsOnce?: Promise<void>;
  private known = '';
  /* what is wrong with the files of its elements, and what the checks of the tools find in them */
  private readonly checks: FileChecks;
  /* the files whose entry was read again with other keys, which are checked again once their level is read */
  private readonly rekeyed = new Set<Node>();
  /** The settings of a kind's tool as the project's, the workspace's and the host's levels say them (useToolSettings). */
  toolSettingsOf(kind: string): Readonly<Record<string, unknown>> | undefined {
    return this.checks.findings.settingsOf(kind);
  }
  /* when each file of the project changed that was found holding something: a file that is being emptied is told by
     it from one that was left empty (filled.ts) */
  readonly heldAt: Whole = new Map();
  root!: Node;

  readonly id: string;
  /* the project's root folder, as it really is */
  readonly folder: string;
  readonly where: Where;
  /* what follows a link; a project that was given none shows a link as itself, with nothing under it */
  private readonly links?: Links | undefined;
  /* how long a change takes to settle, for a file that is being written (filled.ts) */
  readonly settles?: Settles | undefined;
  /* what a project that is no solution of the user portal is: the data folder of the administration portal */
  readonly as: ProjectForm;

  private constructor(
    id: string,
    folder: string,
    where: Where,
    catalogue: CatalogueSnapshot,
    roots: Roots,
    links?: Links,
    settles?: Settles,
    as: ProjectForm = {},
  ) {
    this.id = id;
    this.folder = folder;
    this.where = where;
    this.links = links;
    this.settles = settles;
    this.as = as;

    this.roots = roots;
    this.checks = new FileChecks(this);
    this.useCatalogue(catalogue);
  }

  /* Takes the kinds there are now, and says whether they are others than before: a tool was added or taken away while
     the program runs, so what a folder holds is to be read again with them. */
  useCatalogue(catalogue: CatalogueSnapshot): boolean {
    const same = JSON.stringify(this.kinds) === JSON.stringify(catalogue.kinds);
    this.kinds = catalogue.kinds;
    this.byType = new Map(catalogue.kinds.map(kind => [typeOf(kind.type), kind]));
    this.byName = new Map(catalogue.kinds.map(kind => [kind.name, kind]));
    this.defaults = catalogue.defaultAccepts.flatMap(name => {
      const kind = this.byName.get(name);
      return kind ? [typeOf(kind.type)] : [];
    });
    return !same;
  }

  /* Opens the project a folder is. Refused where the folder has no .adp of a solution that can be read. */
  static async open(
    id: string,
    folder: string,
    catalogue: CatalogueSnapshot,
    links?: Links,
    settles?: Settles,
    as: ProjectForm = {},
  ): Promise<DiskProject> {
    const roots = await Roots.of(folder);
    const real = await roots.resolve(folder, '');
    const project = new DiskProject(id, real, await whereOf(real), catalogue, roots, links, settles, as);
    const own = await project.settingsAt('');
    const rootKind = as.rootKind ?? SOLUTION;
    if (!own || 'error' in own || typeOf(own.settings.kind) !== rootKind) {
      throw new Refused(
        'no-project',
        `${real} holds no project: ${!own ? `it has no ${SETTINGS_FILE} file` : 'error' in own ? `its ${SETTINGS_FILE} file cannot be read. ${own.error}` : `its ${SETTINGS_FILE} file is not that of ${rootKind === SOLUTION ? 'a solution' : 'this portal'}`}.`,
      );
    }
    project.root = project.rootOf(own.settings);
    project.byId.set(project.root.id, project.root);
    return project;
  }

  /* ---- reading ------------------------------------------------------------------------------------------------- */

  /* one thing at a time: a level is not read while the same level is read again for a change */
  private alone<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run, run);
    this.queue = next.catch(ignored('workspace/project'));
    return next;
  }
  /* The folder a path from the project's root is read from, and the path from there: the folder a link leads to for
     what is under the link, and the project's root folder for everything else. A link's own settings files are where
     the link is. */
  private placed(path: string): { folder: string; rest: string; link?: Node } {
    for (let cut = path.lastIndexOf('/'); cut > 0; cut = path.lastIndexOf('/', cut - 1)) {
      const link = this.mounts.get(path.slice(0, cut));
      const rest = path.slice(cut + 1);
      if (link?.linked?.followed && rest !== SETTINGS_FILE && rest !== USER_SETTINGS_FILE) {
        /* the settings files of that folder itself are named <link>/./.adp (nodes.ts, levelPath) */
        return { folder: link.linked.followed.folder, rest: rest.replace(/^\.(\/|$)/, ''), link };
      }
    }
    return { folder: this.folder, rest: path };
  }
  /* where a path from the project's root is on the computer; refused where it leads out of the project and of what
     its links lead to */
  absolute(path: string): Promise<string> {
    if (this.as.closed?.(path, false)) {
      return Promise.reject(new Refused('outside', this.as.closedWords ?? ''));
    }
    const { folder, rest } = this.placed(path);
    return this.roots.resolve(folder, rest);
  }
  /* the folder a path is an entry of, as it really is: of one directly under a link, the folder the link leads to */
  holds(path: string): Promise<string> {
    const { folder, rest } = this.placed(path);
    return this.roots.resolve(folder, rest.includes('/') ? rest.slice(0, rest.lastIndexOf('/')) : '');
  }
  /* refused for a path under a link that follows a branch or a tag: what it brings is read, and never written (FR-040) */
  writable(path: string): void {
    const link = this.linkAt(path);
    if (link) {
      throw readOnly(link);
    }
  }
  /* The links that lead to a folder as it is checked out, each by where the link is and the folder it leads to: what
     changes in that folder shows under the link. A work tree the program keeps changes only when a link is updated. */
  checkedOut(): Array<{ path: string; folder: string }> {
    return [...this.mounts].flatMap(([path, link]) => {
      const followed = link.linked?.followed;
      return followed && !followed.commit ? [{ path, folder: followed.folder }] : [];
    });
  }
  /* The links that are read from a clone the program keeps, each a repository of its own beside the project's: the
     link, and where it leads. A link that reads the project's own folder as it is checked out is none. */
  linkedRoots(): Array<{ link: Node; followed: Followed }> {
    return [...this.mounts.values()]
      .flatMap(link => {
        const followed = link.linked?.followed;
        return followed?.commit ? [{ link, followed }] : [];
      })
      .sort((a, b) => (a.link.path < b.link.path ? -1 : a.link.path > b.link.path ? 1 : 0));
  }
  /* the links that lead to a folder as it is checked out, which are changed here: each is a root of its own in what
     git says, of the repository the folder is in */
  ownRoots(): Array<{ link: Node; followed: Followed }> {
    return [...this.mounts.values()]
      .flatMap(link => {
        const followed = link.linked?.followed;
        return followed?.editable ? [{ link, followed }] : [];
      })
      .sort((a, b) => (a.link.path < b.link.path ? -1 : a.link.path > b.link.path ? 1 : 0));
  }
  /* the link that makes a path read-only, where it is under one */
  linkAt(path: string): Node | undefined {
    return readThrough(this.placed(path).link);
  }
  /* The folder an element is in as a program is to know it: the project's root folder, or the one the nearest link
     leads to that is read as it is checked out, with where that is from the project's root folder. A link is in the
     folder it leads to. */
  homeOf(node: Node): { root: string; at: string } {
    const link = leadsToOwn(node) ? node : node.via;
    return link?.linked?.followed?.editable
      ? { root: link.linked.followed.folder, at: link.path }
      : { root: this.folder, at: '' };
  }
  /* where what a folder of the project holds is: for a link, the folder it leads to */
  private holding(path: string): Promise<string> {
    const followed = this.mounts.get(path)?.linked?.followed;
    return followed ? Promise.resolve(followed.folder) : this.absolute(path);
  }
  /* the folders the project is read from: its own, and the one each link leads to */
  private async rooted(): Promise<void> {
    const folders = [...this.mounts.values()].flatMap(link => link.linked?.followed?.folder ?? []);
    const at = folders.join('\n');
    if (at === this.rootedAt) {
      return;
    }
    this.roots = await Roots.of(this.folder, ...folders);
    this.rootedAt = at;
  }
  /* the places a link is read through, by the link its own file is read through: the project, then every link above
     it */
  private through(via: Node | undefined): Place[] {
    const above: Place[] = [];
    for (let link = via; link; link = link.via) {
      if (link.linked?.followed) {
        above.unshift(link.linked.followed);
      }
    }
    const { repository, root } = this.where;
    return [{ repository, commit: '', root, tree: repository }, ...above];
  }
  /* Where a link leads, and the .adp of that folder, which is the element the link shows as. Refused in words where
     it cannot be followed, or leads to no project. */
  private async led(
    link: KeptLink | undefined,
    via: Node | undefined,
    update = false,
  ): Promise<{ followed: Followed & { before: string }; settings: Settings; called?: string | undefined }> {
    if (!this.links) {
      throw new NotFollowed('Nothing here follows a link.');
    }
    if (!link) {
      throw new NotFollowed('It names no repository.');
    }
    const followed = await this.links.follow(link, this.through(via), update);
    const to = followed.root || 'the root of the repository';
    const kept = await textOf(onDisk(followed.folder, SETTINGS_FILE));
    if (kept === null) {
      throw new NotFollowed(`${to} holds no project: it has no ${SETTINGS_FILE} file.`);
    }
    const read = readSettings(kept);
    if ('error' in read) {
      throw new NotFollowed(`The ${SETTINGS_FILE} file of ${to} cannot be read. ${read.error}`);
    }
    if (typeOf(read.settings.kind) === LINK) {
      throw new NotFollowed(`${to} is a link itself, and a link leads to a project.`);
    }
    return { followed, settings: read.settings, called: await this.calledIn(followed.folder, read.settings.kind) };
  }
  /* the name of the file a kind that names it after its folder ('*') is kept as in a folder a link leads to: that of
     the folder where there is one, or else of the first that is there */
  private async calledIn(folder: string, kind: string): Promise<string | undefined> {
    const [first] = this.byType.get(typeOf(kind))?.storedFiles ?? [];
    if (!first?.startsWith('*')) {
      return undefined;
    }
    const ending = first.slice(1);
    const names = (await readdir(folder).catch((): string[] => []))
      .filter(name => name.endsWith(ending) && name !== ending)
      .map(name => name.slice(0, -ending.length))
      .sort(textOrder);
    return names.find(name => name === basename(folder)) ?? names[0];
  }
  /* the name the files an element is kept as go by, where they are named after their folder */
  calledOf(node: Node): string {
    return node.linked?.called ?? node.found.disk;
  }
  /* where a link of the project's own would lead, and what the project there is called, before anything is written
     of it: refused in the words of a link that cannot be followed */
  async leads(link: KeptLink, via?: Node): Promise<Followed & { name: string }> {
    try {
      const { followed, settings } = await this.led(link, via);
      return { ...followed, name: settings.name };
    } catch (error) {
      if (error instanceof NotFollowed) {
        throw new Refused('invalid', error.message);
      }
      throw error;
    }
  }
  /* several links updated as one update, in which the remote of a repository is asked once (links.ts) */
  updating<T>(run: () => Promise<T>): Promise<T> {
    return this.links ? this.links.once(run) : run();
  }
  /* Asks the remote of a link's repository, and brings the work tree of its branch to where the branch stands now.
     Answers where it was and where it is, and the own files of the links that read that work tree: each is read anew
     when `refresh` is handed it. Refused in git's words where the remote cannot be asked. */
  update(node: Node): Promise<{ before: string; after: string; ref: string; paths: string[] }> {
    return this.alone(async () => {
      const link = this.isLink(node) ? node.found.own?.link : undefined;
      if (!link) {
        throw new Refused('invalid', `${node.found.name} is not a linked repository.`);
      }
      let led: Awaited<ReturnType<DiskProject['led']>>;
      try {
        led = await this.led(link, node.via, true);
      } catch (error) {
        if (error instanceof NotFollowed) {
          throw new Refused('git', error.message);
        }
        throw error;
      }
      const { before, commit, tree, ref } = led.followed;
      const paths: string[] = [];
      for (const other of this.byId.values()) {
        if (other.linked && (other === node || other.linked.followed?.tree === tree) && outdated(other, led.followed)) {
          other.linked.stale = true;
          paths.push(settingsPath(other.path));
        }
      }
      return { before, after: commit, ref, paths };
    });
  }
  private unlinked(node: Node): void {
    if (this.mounts.get(node.path) === node) {
      this.mounts.delete(node.path);
    }
    node.linked = undefined;
  }
  /* Follows a link: where it leads, and the .adp of that folder, which is the element the link shows as. One that
     cannot be followed is an error of its own file, with nothing under it (FR-026). */
  private async follow(node: Node): Promise<void> {
    const link = node.found.own?.link;
    const path = settingsPath(node.path);
    const named = JSON.stringify(link ?? null);
    this.unlinked(node);
    if (!this.links) {
      return;
    }
    const fail = (why: string, refs: string[] = []): void => {
      node.linked = {
        named,
        refs,
        error: {
          code: 'link',
          message: `${path} is a link that cannot be followed. ${why}`,
          paths: [path],
          itemId: node.id,
        },
      };
    };
    try {
      node.linked = { named, ...(await this.led(link, node.via)) };
      this.mounts.set(node.path, node);
    } catch (error) {
      if (!(error instanceof NotFollowed)) {
        throw error;
      }
      fail(error.message, error.refs);
    } finally {
      await this.rooted();
    }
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
    if (settings.icon) {
      found.icon = settings.icon;
    }
    if (settings.colour) {
      found.colour = settings.colour;
    }
    return { id: settings.id, path: '', found };
  }
  /* the bytes of a file of the project, read once it is filled or has been still (filled.ts) */
  readFilled(file: string): Promise<Uint8Array> {
    return readFilled(file, this.settles, undefined, this.heldAt);
  }
  /* the .adp of a folder as it reads; nothing where the folder has none */
  private async settingsAt(folder: string): Promise<Read<Settings> | undefined> {
    const path = settingsPath(folder);
    let read: string;
    try {
      /* an .adp that is being written is read once it is filled (filled.ts) */
      read = Buffer.from(await this.readFilled(await this.absolute(path))).toString('utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        return undefined;
      }
      return { error: error instanceof Refused ? error.message : `It cannot be opened (${code ?? 'unknown'}).` };
    }
    this.marks(path, read);
    const settings = readSettings(read);
    /* what the schema of its kind's settings does not allow is a warning of the element; the .adp is used as it reads */
    if ('error' in settings) {
      this.checks.findings.clear(path);
    } else {
      const { id, kind } = settings.settings;
      this.checks.findings.say(path, id, settingsFindings(kind, settings.plain));
    }
    return settings;
  }
  /* remembers whether a file holds the markers of a conflict */
  private marks(path: string, read: string): void {
    if (hasConflictMarkers(read)) {
      this.conflicted.add(path);
    } else {
      this.conflicted.delete(path);
    }
  }
  /* a file that is an .adp of its own as it reads: the document of its kind, with what identifies it */
  private async documentAt(path: string): Promise<DocumentRead | undefined> {
    let bytes: Uint8Array;
    try {
      bytes = await this.readFilled(await this.absolute(path));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return { error: error instanceof Refused ? error.message : `It cannot be opened (${code ?? 'unknown'}).` };
    }
    const read = text.read(bytes, path);
    if ('notText' in read) {
      return { error: read.notText };
    }
    this.marks(path, read.text);
    /* a registration is the file of the tool it names, beside the elements: no document of its own */
    if (isRegistration(read.text)) {
      return undefined;
    }
    return readDocument(read.text);
  }
  /* the level of a folder element, read from disk; was is the level as it was read before, whose elements stay the
     ones they were where they are still there */
  private async read(node: Node, was?: Held): Promise<Held> {
    /* a link holds what the folder it leads to holds, as the .adp of that folder says */
    const settings = node.linked?.settings ?? present(node.found.own, 'node.found.own');
    const errors: DiskError[] = [];
    const entries = await this.listed(node.path);
    const loose: string[] = [];
    const listing = await this.listing(node, entries, loose, errors);
    const level = readLevel(
      node.path,
      settings,
      listing,
      this.kinds,
      takenBy(settings, this.kinds, this.defaults),
      this.calledOf(node),
    );
    errors.push(...level.errors);
    const user = await this.userSettings(node, entries, errors);
    const out = new Set(entries.filter(entry => entry.leadsOut).map(entry => entry.name));
    const before = new Map((was?.children ?? []).map(child => [child.path, child]));
    const children: Node[] = [];
    for (const found of level.items) {
      if (!isPlainFile(found)) {
        children.push(await this.childOf(node, found, before, out.has(found.disk)));
      }
    }
    const plain = level.items.filter(isPlainFile).map(found => found.disk);
    return {
      settings,
      user,
      children,
      files: [...plain, ...level.files.filter(name => !OWN.has(name)), ...loose.sort(textOrder)],
      errors,
      carried: level.carried,
    };
  }
  /* What the folder of an element holds, each folder and each document with what its own .adp reads as. The files of a
     folder that is no element are put in loose, and what is wrong with a document in errors. */
  private async listing(
    node: Node,
    entries: readonly Entry[],
    loose: string[],
    errors: DiskError[],
  ): Promise<Listed[]> {
    /* the files a kind keeps its folder's document in, as the graph.adp of a knowledge graph, are none of its elements */
    const own = new Set(keptNames(this.kind(node)?.storedFiles ?? [], this.calledOf(node)));
    const listing: Listed[] = [];
    for (const { name, folder } of [...entries].sort((a, b) => textOrder(a.name, b.name))) {
      const path = join(node.path, name);
      /* git's own is never part of a project; nor is a folder the project is closed to: it is no element, and its files
         are no files of this level */
      if (name === '.git' || (folder && this.as.closed?.(path, true))) {
        continue;
      }
      if (folder) {
        listing.push(await this.listedFolder(path, name, loose));
      } else if (isAdpDocument(name) && !own.has(name) && !keptEndings().some(end => name.endsWith(end))) {
        /* a file that is an .adp of its own says what it is itself, as the .adp of a folder does; one a tool keeps of an
           item is none: it is a file beside the elements, checked with the item (checkKept) */
        listing.push(await this.listedDocument(path, name, errors));
      } else {
        listing.push({ name, folder: false });
      }
    }
    return listing;
  }
  private async listedFolder(path: string, name: string, loose: string[]): Promise<Listed> {
    const own = await this.settingsAt(path);
    if (own) {
      return { name, folder: true, own };
    }
    /* a folder that is no element: its files are files beside the elements of this level */
    await this.loose(path, name, loose);
    return { name, folder: true };
  }
  private async listedDocument(path: string, name: string, errors: DiskError[]): Promise<Listed> {
    const document = await this.documentAt(path);
    if (!document) {
      return { name, folder: false };
    }
    const wrong = await this.checks.checkDocument(path, document);
    if (wrong) {
      errors.push(wrong);
    }
    return { name, folder: false, document };
  }
  /* what a person set for themselves on a level; what is wrong with it is put in errors */
  private async userSettings(
    node: Node,
    entries: readonly Entry[],
    errors: DiskError[],
  ): Promise<UserSettings | undefined> {
    const path = userSettingsPath(node.path);
    /* what a person set for themselves on a link is beside the link's own file, in the project */
    const there =
      node.linked ?? entries.some(entry => entry.name === USER_SETTINGS_FILE && !entry.folder && !entry.leadsOut);
    const kept = there ? await textOf(await this.absolute(path)) : null;
    if (kept === null) {
      return undefined;
    }
    if (hasConflictMarkers(kept)) {
      errors.push(conflictError(path));
      return undefined;
    }
    const read = readUserSettings(kept);
    if ('error' in read) {
      errors.push({ code: 'unreadable-settings', message: `${path} cannot be read. ${read.error}`, paths: [path] });
      return undefined;
    }
    return read.settings;
  }
  /* An element of a level as its files give it: the one there was at its path, where it is still that. out is true for
     a link in the file system that leads out of the project. */
  private async childOf(node: Node, found: Found, before: ReadonlyMap<string, Node>, out: boolean): Promise<Node> {
    const path = join(node.path, found.disk);
    const id = await this.idAt(path, found.id);
    const same = before.get(path);
    const child: Node = same?.id === id ? same : { id, path, found };
    child.parent = node;
    /* a file whose entry's keys are others, as the version of NVG it is read as, is checked again at once */
    if (same === child && JSON.stringify(same.found.keys ?? {}) !== JSON.stringify(found.keys ?? {})) {
      child.seen = undefined;
      this.rekeyed.add(child);
    }
    child.found = found;
    child.via = node.linked ? node : node.via;
    child.out = out;
    if (out) {
      child.wrong = {
        code: 'unreadable-document',
        message: `${path} is a link in the file system that leads out of the project, and is not read.`,
        paths: [path],
        itemId: id,
      };
    }
    this.byId.set(id, child);
    return child;
  }
  /* The id an element at a path goes by. An id that another element carries already is an error, and this one goes by an
     id made from its path. An element that is no longer where it was has been moved here, and keeps its id. */
  private async idAt(path: string, id: string): Promise<string> {
    const taken = this.byId.get(id);
    if (!taken || taken.path === path) {
      return id;
    }
    if (await this.there(taken.path)) {
      return shortGuidOf('twice\n' + path);
    }
    this.forget(taken);
    return id;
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
      return await this.roots.list(await this.holding(path));
    } catch {
      return [];
    }
  }
  /** What a folder of the project holds, without git's own, what the project is closed to and what leads out of it. */
  async entries(path: string): Promise<Array<{ name: string; folder: boolean }>> {
    return (await this.listed(path))
      .filter(
        entry => entry.name !== '.git' && !entry.leadsOut && !this.as.closed?.(join(path, entry.name), entry.folder),
      )
      .sort((a, b) => textOrder(a.name, b.name));
  }
  /** What a path of the project holds, as text, or that it is a folder; undefined where it is not there, is no text or
      too large, or is outside the folders of the project. */
  async readAt(path: string): Promise<string | 'folder' | undefined> {
    try {
      const file = await this.absolute(path);
      const about = await stat(file);
      if (about.isDirectory()) {
        return 'folder';
      }
      if (!about.isFile() || text.tooLarge(about.size)) {
        return undefined;
      }
      const read = text.read(await readBytes(file));
      return 'notText' in read ? undefined : read.text;
    } catch {
      return undefined;
    }
  }
  /** Where a path of the project really is, by its path from the root folder too, with every link in the file system on
      the way followed; undefined where that is in another folder than the one it is read from. */
  async realAt(path: string): Promise<string | undefined> {
    const { folder, link } = this.placed(path);
    try {
      const [real, root] = await Promise.all([this.absolute(path), realpath(folder)]);
      const under = real
        .slice(root.length + 1)
        .split(sep)
        .join('/');
      return real.startsWith(root + sep) ? join(link?.path ?? '', under) : undefined;
    } catch {
      return undefined;
    }
  }
  /** The repository a path of the project is in, and its path there: under a link, the one it leads to. */
  repositoryAt(path: string): { repository: string; at: string } {
    const { rest, link } = this.placed(path);
    const followed = link?.linked?.followed;
    return followed
      ? { repository: followed.tree, at: join(followed.root, rest) }
      : { repository: this.where.repository, at: join(this.where.root, rest) };
  }
  /* Every file under a folder of the project at any depth, by its path from that folder, with its size: what Save As
     in a browser saves of the folder. Git's own, what the project is closed to and what leads out of it are left
     out, as they are of the File System view. */
  async filesUnder(path: string): Promise<Array<{ path: string; size: number }>> {
    const found: Array<{ path: string; size: number }> = [];
    await this.gather(path, '', found);
    return found;
  }
  /* every file of the project whose name has an ending, by its path from the root folder, without what a package
     manager puts there */
  async filesEnding(ending: string): Promise<string[]> {
    const found: string[] = [];
    const walk = async (folder: string): Promise<void> => {
      for (const entry of (await this.listed(folder)).sort((a, b) => textOrder(a.name, b.name))) {
        const at = join(folder, entry.name);
        if (UNSEARCHED.has(entry.name) || entry.leadsOut || this.as.closed?.(at, entry.folder)) {
          continue;
        }
        if (entry.folder) {
          await walk(at);
        } else if (entry.name.toLowerCase().endsWith(ending.toLowerCase()) && found.length < MOST_FOUND) {
          found.push(at);
        }
      }
    };
    await walk('');
    return found;
  }
  private async gather(folder: string, under: string, into: Array<{ path: string; size: number }>): Promise<void> {
    for (const entry of (await this.listed(folder)).sort((a, b) => textOrder(a.name, b.name))) {
      if (entry.name === '.git' || entry.leadsOut) {
        continue;
      }
      const at = join(folder, entry.name);
      if (this.as.closed?.(at, entry.folder)) {
        continue;
      }
      if (entry.folder) {
        await this.gather(at, join(under, entry.name), into);
      } else {
        into.push({ path: join(under, entry.name), size: (await this.about(at))?.size ?? 0 });
      }
    }
  }
  /* every file under a folder that is no element, by its path from the level it is beside */
  private async loose(folder: string, under: string, into: string[]): Promise<void> {
    for (const entry of await this.listed(folder)) {
      if (entry.name === '.git') {
        continue;
      }
      if (entry.folder && this.as.closed?.(join(folder, entry.name), true)) {
        continue;
      }
      if (entry.folder) {
        await this.loose(join(folder, entry.name), join(under, entry.name), into);
      } else {
        into.push(join(under, entry.name));
      }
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
  /* true for an element whose own file is that of a link */
  isLink(node: Node): boolean {
    return !!node.found.own && typeOf(node.found.own.kind) === LINK;
  }
  /* whether an element holds a level: a folder with an .adp of its own, and a link once it was followed, which holds
     what the folder it leads to has */
  private levelled(node: Node): boolean {
    if (!node.found.folder || !node.found.own) {
      return false;
    }
    return !this.isLink(node) || !!node.linked?.settings;
  }
  private async heldOf(node: Node): Promise<Held | undefined> {
    if (this.isLink(node) && !node.linked) {
      await this.follow(node);
    }
    if (!this.levelled(node)) {
      return undefined;
    }
    return (node.held ??= await this.read(node));
  }
  /* true for an element kept as the files of its folder (a web page) */
  private paged(node: Node): boolean {
    const kind = this.kind(node);
    return !!kind && !!folderOf(kind);
  }
  /* Reads an element and everything under it. The files of a level are looked at side by side, a few at a time: each
     is a question or two to the system, and a folder of ten thousand of them is read in the time the system takes to
     answer, not in the time it takes to ask one after the other (SC-013). */
  private async deepFiles(node: Node): Promise<void> {
    await this.alone(() => this.checks.check(node));
    const children = node.held?.children ?? [];
    const files = children.filter(child => !child.found.folder);
    for (const one of node.found.folder ? [node, ...files] : files) {
      if (toolsAdded(one).length) {
        await this.alone(() => this.checks.checkKept(one));
      }
    }
    await this.checkFiles(node, files);
    for (const child of children) {
      if (child.found.folder) {
        await this.deepFiles(child);
      }
    }
  }
  /* looks at the files of the level of an element */
  private async checkFiles(node: Node, files: readonly Node[]): Promise<void> {
    const folder = files.length ? await this.holding(node.path).catch(ignored('workspace/project')) : undefined;
    for (let from = 0; from < files.length; from += SIDE_BY_SIDE) {
      /* nobody waits for the files of a large project yet: what a page asks for goes first (activity.ts) */
      if (this.givingWay && !this.awaited) {
        await quiet(this.givingWay);
      }
      await this.alone(() =>
        Promise.all(files.slice(from, from + SIDE_BY_SIDE).map(file => this.checks.check(file, folder))),
      );
    }
  }
  /* reads the level of an element and of every element under it */
  private async deepLevels(node: Node): Promise<void> {
    await this.alone(() => this.heldOf(node));
    for (const child of node.held?.children ?? []) {
      if (child.found.folder) {
        await this.deepLevels(child);
      }
    }
  }
  /* The levels of the whole project, read once in the background: a folder each, and no file of an element. What
     spans a project and is said by its settings waits for it: an id two elements carry, the settings of every level,
     an element by its id that no level named yet. */
  levelsRead(): Promise<void> {
    return (this.levelsOnce ??= this.deepLevels(this.root).then(() => this.lacks()));
  }
  /* The whole project, read once in the background: its levels, and then every file of an element, for what is wrong
     in it. */
  whole(background = false): Promise<void> {
    if (!background) {
      this.awaited = true;
    } else if (this.large()) {
      this.givingWay ??= { spentMs: 0 };
    }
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
    if (!this.large()) {
      await this.whole();
    }
  }
  /* reads what git is told of the project's files in its root folder, and says what that lacks */
  private async lacks(): Promise<void> {
    const read = async (name: string): Promise<string | undefined> => {
      try {
        return await readText(await this.absolute(name));
      } catch {
        return undefined;
      }
    };
    this.rootFiles = { ignore: await read(IGNORE_FILE), attributes: await read(ATTRIBUTES_FILE) };
    this.lacked();
  }
  /* what the root files lack, for the project as it was read: a document that is an .adp of its own asks for a line
     of its own (project-format.md, section 7) */
  private lacked(): void {
    const documents = this.all().some(node => node.found.adp);
    this.lacking = rootWarnings(this.rootFiles.ignore, this.rootFiles.attributes, documents);
  }
  /* What the root folder lacks for git: nothing is written for it, and nothing is disabled by it. Each is said of the
     file it is about. */
  warnings(): Warning[] {
    return [
      ...this.lacking.map(message => ({ message, path: nth(message.split(' '), 0) })),
      ...this.checks.findings.warnings(id => this.byId.has(id)),
    ];
  }
  /* everything that is wrong, as one text: another whenever what is wrong is */
  private wrong(): string {
    return JSON.stringify([this.errors(), this.warnings()]);
  }

  /* ---- what is read ---------------------------------------------------------------------------------------------- */

  node(id: string): Node | undefined {
    return this.byId.get(id);
  }
  /* an element by where it is, from the project's root folder, as far as its levels were read */
  at(path: string): Node | undefined {
    let node: Node | undefined = this.root;
    if (!path) {
      return node;
    }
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
  /* the folder of every level that was read, each named as a whole (`refresh`) */
  readFolders(): string[] {
    const under = (node: Node): string[] =>
      node.held ? [node.path ? node.path + '/.' : '.', ...node.held.children.flatMap(under)] : [];
    return under(this.root);
  }
  /* the kind of an element, where a tool here knows it; a link that was followed is of the kind of what it leads to */
  kind(node: Node): Kind | undefined {
    return this.byType.get(typeOf(node.linked?.settings?.kind ?? node.found.kind));
  }
  /* a kind by the name the pages call it by */
  kindNamed(name: string): Kind | undefined {
    return this.byName.get(name);
  }
  /* a kind by its type, with or without a version, where a tool here knows it */
  kindOfType(type: string): Kind | undefined {
    return this.byType.get(typeOf(type));
  }
  /* whether an element holds a level that is read from its own folder */
  isLevel(node: Node): boolean {
    return this.levelled(node);
  }
  /* the types of the kinds a level takes: what its .adp says, or else what its kind names, or else what any folder
     takes */
  takes(node: Node): readonly string[] {
    const own = node.linked?.settings ?? node.found.own;
    return (own && takenBy(own, this.kinds, this.defaults)) ?? this.defaults;
  }
  /* the names a folder of the project holds, of its files and its folders alike */
  async names(path: string): Promise<string[]> {
    return (await this.listed(path)).map(entry => entry.name);
  }

  /* An element as the contract has an item, with the ids of its children; what a connection is sent of it is up to who
     sends it. Its level is read for it, since an item says how many children it has and which files are beside
     them. */
  private async make(node: Node): Promise<ItemInit> {
    const held = await this.heldOf(node);
    const kind = this.kind(node);
    const shown = kind ?? this.byType.get(node.found.folder ? GROUP_TYPE : FILE_TYPE);
    const item = itemOf(node, held, {
      kind,
      shown: shown?.name ?? '',
      called: this.calledOf(node),
      link: this.isLink(node) ? node.found.own?.link : undefined,
      nameOf: type => this.kindOfType(type)?.name,
    });
    node.made = JSON.stringify(item);
    return item;
  }
  items(nodes: readonly Node[]): Promise<ItemInit[]> {
    return this.alone(async () => {
      const made: ItemInit[] = [];
      for (const node of nodes) {
        made.push(await this.make(node));
      }
      return made;
    });
  }

  /* the settings of the levels that have one, as the files hold them; whole() has to be over */
  levels(): LevelInit[] {
    return this.all().flatMap(node => levelOf(node) ?? []);
  }

  /* the ids that more than one element carries: an id is carried once in the project, and once in each project a link
     leads to, which has ids of its own */
  private twice(nodes: readonly Node[]): DiskError[] {
    const own: Carried = { id: this.root.found.id, settings: SETTINGS_FILE, path: '', name: this.root.found.name };
    const carried = new Map<Node | undefined, Carried[]>([[undefined, [own]]]);
    for (const node of nodes) {
      if (!node.held) {
        continue;
      }
      const within = node.linked ? node : node.via;
      carried.set(within, [...(carried.get(within) ?? []), ...node.held.carried]);
    }
    return [...carried.values()].flatMap(each => duplicateIds(each));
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
      ...nodes.flatMap(node => node.linked?.error ?? []),
      ...this.twice(nodes),
    ];
    return found.map(error => {
      const [path] = error.code === 'unreadable-settings' ? error.paths : [];
      return path !== undefined && this.conflicted.has(path) ? conflictError(path, error.itemId) : error;
    });
  }

  /* ---- reading again --------------------------------------------------------------------------------------------- */

  /* The files there were and are gone. One of them that is there again is a file that was not there before to this
     reading, and is another file to whoever had it open: a page holds it as it was, or as a file that is not there. */
  private readonly left = new Set<string>();
  private forget(node: Node): void {
    if (this.byId.get(node.id) === node) {
      this.byId.delete(node.id);
    }
    if (!node.found.folder) {
      this.left.add(node.id);
    }
    if (this.mounts.get(node.path) === node) {
      this.mounts.delete(node.path);
    }
    for (const child of node.held?.children ?? []) {
      this.forget(child);
    }
  }
  /* Takes the settings of the tools as the project's levels say them now, each a JSON text by its key, and says
     whether the files of a kind whose settings are other ones now are to be checked again, as they are by the next
     refresh. */
  useToolSettings(values: Readonly<Record<string, string>>): boolean {
    const changed = this.checks.findings.useSettings(values);
    this.checkAgain(changed);
    return changed.size > 0;
  }
  /* The tools of these kinds are others now, as when the project runs another version of one, switched one off or on,
     or one was loaded anew: the documents of those kinds are read and checked again by the next refresh, with the tool
     that runs now. Answers whether there are any. */
  useTools(kinds: ReadonlySet<string>): boolean {
    return this.checkAgain(kinds);
  }
  /* has the files of these kinds checked again by the next refresh, and answers whether there are any */
  private checkAgain(kinds: ReadonlySet<string>): boolean {
    let any = false;
    for (const node of this.byId.values()) {
      if (!node.found.folder && kinds.has(this.kind(node)?.name ?? '')) {
        node.seen = undefined;
        this.rekeyed.add(node);
        any = true;
      }
    }
    return any;
  }
  /* Reads again the folders that hold the paths that are named, each from the project's root folder, and says what
     differs from what was read before. A path nothing was read of yet changes nothing that anybody was told. */
  refresh(paths: Iterable<string>): Promise<Differences> {
    return this.alone(async () => {
      const again = new Refresh(this.refreshed(), paths);
      const { differences } = again;
      if (again.empty()) {
        return differences;
      }
      if (again.ofRoot()) {
        await this.readRoot();
      }
      await again.run();
      await this.rooted();
      if (this.scanned && again.ofRoot()) {
        await this.lacks();
      } else if (this.levelsOnce) {
        this.lacked();
      }
      const wrong = this.wrong();
      differences.errors = wrong !== this.known;
      this.known = wrong;
      return differences;
    });
  }
  /* what reading folders again asks of this project (project/refresh.ts) */
  private refreshed(): Refreshed {
    return {
      root: this.root,
      checks: this.checks,
      known: new Set(this.byId.keys()),
      left: this.left,
      rekeyed: this.rekeyed,
      scanned: () => !!this.scanned,
      node: id => this.node(id),
      at: path => this.at(path),
      kind: node => this.kind(node),
      calledOf: node => this.calledOf(node),
      isLink: node => this.isLink(node),
      isLevel: node => this.levelled(node),
      paged: node => this.paged(node),
      heldOf: node => this.heldOf(node),
      read: (node, was) => this.read(node, was),
      beside: node => this.beside(node),
      follow: link => this.follow(link),
      unlinked: node => {
        this.unlinked(node);
      },
      forget: node => {
        this.forget(node);
      },
      make: node => this.make(node),
    };
  }
  /* the root's own .adp as it is by now, and what is wrong with it */
  private async readRoot(): Promise<void> {
    const own = await this.settingsAt('');
    const { id } = this.root;
    const wrong = (code: DiskError['code'], message: string): DiskError => ({
      code,
      message,
      paths: [SETTINGS_FILE],
      itemId: id,
    });
    if (!own || 'error' in own) {
      const why = own ? `${SETTINGS_FILE} cannot be read. ${own.error}` : `The folder has no ${SETTINGS_FILE}.`;
      this.rootErrors = [wrong('unreadable-settings', why)];
      return;
    }
    this.root.found = { ...this.rootOf(own.settings).found, id: this.root.found.id };
    const now = own.settings.id;
    this.rootErrors =
      now === id
        ? []
        : [
            wrong(
              'id-mismatch',
              `${SETTINGS_FILE} gave the project the id ${id} when it was opened, and gives it ${now} now.`,
            ),
          ];
  }
}
