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
import { settingsFindings } from './settings-checks';
import { ignored } from '../../log';
import type { Stats } from 'node:fs';
import { readdir, realpath, stat } from 'node:fs/promises';
import { basename, join as onDisk, sep } from 'node:path';
import { openToRead, readBytes, readText } from '../../files';
import { Refused } from '../../storage/backend';
import { folderOf } from '../common/project';
import { quiet, type GivingWay } from '../common/activity';
import {
  conflictError,
  duplicateIds,
  hasConflictMarkers,
  join,
  settingsPath,
  userSettingsPath,
  type Carried,
  type DiskError,
} from '../../disk/errors';
import { isPlainFile, readLevel, type Found, type KindOnDisk, type Listed } from '../../disk/level';
import { folderReaderOf } from '../../loader/readers';
import { takenBy } from '../../disk/project';
import { ATTRIBUTES_FILE, IGNORE_FILE, rootWarnings } from '../../disk/root-files';
import { readDocument, textFormOf, type DocumentRead } from '../../loader/documents';
import { readSettings, readUserSettings, type Read } from '../../disk/settings';
import { isFlow, isNote, isPlace, type KeptLink, type Settings, type UserSettings } from '../../platform/adp-file';
import type { CatalogueSnapshot, Kind } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { ViewMode } from '../../storage/gen/adp/storage/v1/levels_pb';
import { shortGuidOf } from '../../storage/ids';
import {
  diskOf,
  inSentence,
  isAdpDocument,
  isRegistration,
  keptNames,
  PREVIEW_FILE,
  SETTINGS_FILE,
  USER_SETTINGS_FILE,
  wrapsFolder,
} from '../../storage/rules';
import { userTools } from '../../loader/set';
import { filled, readFilled, type Settles, type Whole } from './filled';
import { NotFollowed, type Followed, type Links, type Place } from './links';
import { Roots, type Entry } from './paths';
import * as text from './text';
import { textOf, whereOf, type Where } from './where';
import {
  leadsToOwn,
  LINK,
  readOnly,
  readThrough,
  SOLUTION,
  type Differences,
  type Held,
  type ItemInit,
  type LevelInit,
  type Node,
  type ProjectForm,
  toolsAdded,
} from './nodes';
import { keptFileOf } from '../../platform/kept-file';
import { toolOf as typeOf } from '../../platform/kind';
import type { Finding } from '../../platform/service/statement';
/* the keys of a kind on a file's entry are read by the sets of tools of the call (etalii.adp spec 117) */
import '../common/catalogue/entry-keys';
import { FILE_TYPE, GROUP_TYPE } from '../../loader/system';
import { textOrder } from '../../platform/order';
import { present } from '../../platform/present';

/* what a check of a tool found in a file: a sentence, or a finding with how bad it is and where (DocumentChecks) */
type CheckFound = string | Finding;
/* how many characters of its hash a commit is named by */
const SHORT = 7;
/* how many files of a level are looked at at the same time when the whole project is read */
const SIDE_BY_SIDE = 32;
/* a project of more elements than this is shown before all of its files were looked at */
const LOOKED_AT_ONCE = 2000;

/* the endings of the files the tools without a kind keep of the items they were added to (ToolNamed.keeps) */
const keptEndings = (): string[] => [
  ...new Set(Object.values(userTools().added ?? {}).flatMap(one => (one.keeps ? [one.keeps] : []))),
];
/** The path of the file a tool keeps of an element: in the folder of one that is a folder, and beside any other. */
export const keptOf = (node: Pick<Node, 'path' | 'found'>, ending: string): string =>
  node.found.folder
    ? join(node.path, keptFileOf(undefined, ending))
    : join(node.path.split('/').slice(0, -1).join('/'), keptFileOf(node.path.split('/').pop(), ending));

const VIEW = { files: ViewMode.FILES, logical: ViewMode.LOGICAL } as const;
/* the files a folder has for itself, which are never listed beside its elements */
const OWN = new Set([SETTINGS_FILE, USER_SETTINGS_FILE, PREVIEW_FILE]);

/* what a look at an element's own file gave: what the system says of it, and what it holds where that is asked */
interface Looked {
  seen: string;
  read?: ReturnType<typeof text.read>;
  /* the start of a file that is no text by its kind (ToolKind.binary) */
  start?: Uint8Array;
}
/* how much of such a file is looked at: a picture says what it is and how large well within it */
const LOOKED_AT = 1024 * 1024;

/* the folders filesEnding does not look in, and the most files it answers */
const UNSEARCHED = new Set(['.git', 'node_modules']);
const MOST_FOUND = 1000;

/* A project as it is on disk: its folders, the links it follows, and the items its files hold for each kind. */
export class DiskProject {
  private roots: Roots;
  /* the links that were followed, by where each is from the project's root folder */
  private readonly mounts = new Map<string, Node>();
  private rootedAt = '';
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
  /* the root's .gitignore and .gitattributes as they were last read */
  private rootFiles: { ignore?: string; attributes?: string } = {};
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
  /* what the checks of the tools found wrong in the files of documents beside what keeps a tool from reading one
     (src/core/platform/service/statement.ts, DocumentChecks): warnings, by the path of the file, with the element it is of */
  private readonly found = new Map<string, { itemId: string; messages: readonly CheckFound[] }>();
  /* the files beside the elements that the checks of elements read, each with the paths of the elements that read it,
     which are checked again when it changes (etalii.adp spec 120) */
  private readonly readers = new Map<string, Set<string>>();
  /* the files whose entry was read again with other keys, which are checked again once their level is read */
  private readonly rekeyed = new Set<Node>();
  /* the settings of each kind's tool (toolSettings.<kind>.<key>) as the project's, the workspace's and the host
     instance's levels say them, the most specific holding, which its checks are given: by kind, by key */
  private toolSettings = new Map<string, Readonly<Record<string, unknown>>>();
  /** The settings of a kind's tool as the project's, the workspace's and the host's levels say them (useToolSettings). */
  toolSettingsOf(kind: string): Readonly<Record<string, unknown>> | undefined {
    return this.toolSettings.get(kind);
  }
  /* when each file of the project changed that was found holding something: a file that is being emptied is told by
     it from one that was left empty (filled.ts) */
  readonly heldAt: Whole = new Map();
  root!: Node;

  private constructor(
    readonly id: string,
    /* the project's root folder, as it really is */
    readonly folder: string,
    readonly where: Where,
    catalogue: CatalogueSnapshot,
    roots: Roots,
    /* what follows a link; a project that was given none shows a link as itself, with nothing under it */
    private readonly links?: Links,
    /* how long a change takes to settle, for a file that is being written (filled.ts) */
    readonly settles?: Settles,
    /* what a project that is no solution of the user portal is: the data folder of the administration portal */
    readonly as: ProjectForm = {},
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
  ): Promise<{ followed: Followed & { before: string }; settings: Settings; called?: string }> {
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
        if (!other.linked || (other !== node && other.linked.followed?.tree !== tree)) {
          continue;
        }
        /* one that reads the same commit is read anew all the same where the repository has other branches now */
        const same = JSON.stringify(other.linked.followed?.heads) === JSON.stringify(led.followed.heads);
        if (other.linked.followed?.commit === commit && same && !other.linked.error) {
          continue;
        }
        other.linked.stale = true;
        paths.push(settingsPath(other.path));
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
    if (hasConflictMarkers(read)) {
      this.conflicted.add(path);
    } else {
      this.conflicted.delete(path);
    }
    const settings = readSettings(read);
    /* what the schema of its kind's settings does not allow is a warning of the element; the .adp is used as it reads */
    const findings = 'error' in settings ? [] : settingsFindings(settings.settings.kind, settings.plain);
    if (findings.length && 'settings' in settings) {
      this.found.set(path, { itemId: settings.settings.id, messages: findings });
    } else {
      this.found.delete(path);
    }
    return settings;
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
    if (hasConflictMarkers(read.text)) {
      this.conflicted.add(path);
    } else {
      this.conflicted.delete(path);
    }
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
    /* the files a kind keeps its folder's document in, as the graph.adp of a knowledge graph, are none of its elements */
    const own = new Set(keptNames(this.kind(node)?.storedFiles ?? [], this.calledOf(node)));
    const out = new Set(entries.filter(entry => entry.leadsOut).map(entry => entry.name));
    const loose: string[] = [];
    const listing: Listed[] = [];
    for (const entry of entries.sort((a, b) => textOrder(a.name, b.name))) {
      /* git's own is never part of a project */
      if (entry.name === '.git') {
        continue;
      }
      /* nor is a folder the project is closed to: it is no element, and its files are no files of this level */
      if (entry.folder && this.as.closed?.(join(node.path, entry.name), true)) {
        continue;
      }
      if (!entry.folder) {
        /* a file that is an .adp of its own says what it is itself, as the .adp of a folder does */
        /* one a tool keeps of an item is none: it is a file beside the elements, checked with the item (checkKept) */
        if (isAdpDocument(entry.name) && !own.has(entry.name) && !keptEndings().some(end => entry.name.endsWith(end))) {
          const path = join(node.path, entry.name);
          const document = await this.documentAt(path);
          if (!document) {
            listing.push({ name: entry.name, folder: false });
            continue;
          }
          listing.push({ name: entry.name, folder: false, document });
          /* one whose file is YAML of its tool's document is looked at with the other files (check) */
          if ('identity' in document && textFormOf(document.identity.kind)) {
            continue;
          }
          /* a document its file reads as and its tool does not read whole is an error of its own: it is named by
             what identifies it, and repaired as text */
          const fault =
            'error' in document
              ? undefined
              : userTools().reads[this.byType.get(typeOf(document.identity.kind))?.name ?? '']?.(document.document);
          if (fault && !('error' in document)) {
            errors.push({
              code: 'unreadable-document',
              message: `${path} cannot be read by its tool. It is not what its tool reads: ${fault}.`,
              paths: [path],
              itemId: document.identity.id,
              asText: true,
            });
          }
          /* and what its tool finds wrong in one it reads is a warning of its own */
          if ('error' in document || fault) {
            this.found.delete(path);
          } else {
            await this.findingsOf(path, document.identity.id, this.byType.get(typeOf(document.identity.kind))?.name, {
              document: document.document,
            });
          }
        } else {
          listing.push({ name: entry.name, folder: false });
        }
        continue;
      }
      const theirs = await this.settingsAt(join(node.path, entry.name));
      listing.push(theirs ? { name: entry.name, folder: true, own: theirs } : { name: entry.name, folder: true });
      /* a folder that is no element: its files are files beside the elements of this level */
      if (!theirs) {
        await this.loose(join(node.path, entry.name), entry.name, loose);
      }
    }
    const level = readLevel(
      node.path,
      settings,
      listing,
      this.kinds,
      takenBy(settings, this.kinds, this.defaults),
      this.calledOf(node),
    );
    errors.push(...level.errors);

    let user: UserSettings | undefined;
    const userPath = userSettingsPath(node.path);
    /* what a person set for themselves on a link is beside the link's own file, in the project */
    const kept =
      node.linked || entries.some(entry => entry.name === USER_SETTINGS_FILE && !entry.folder && !entry.leadsOut)
        ? await textOf(await this.absolute(userPath))
        : null;
    if (kept !== null) {
      const read = readUserSettings(kept);
      if (hasConflictMarkers(kept)) {
        errors.push(conflictError(userPath));
      } else if ('error' in read) {
        errors.push({
          code: 'unreadable-settings',
          message: `${userPath} cannot be read. ${read.error}`,
          paths: [userPath],
        });
      } else {
        user = read.settings;
      }
    }

    const before = new Map((was?.children ?? []).map(child => [child.path, child]));
    const children: Node[] = [];
    for (const found of level.items) {
      if (isPlainFile(found)) {
        continue;
      }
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
      /* a file whose entry's keys are others, as the version of NVG it is read as, is checked again at once */
      if (same === child && JSON.stringify(same.found.keys ?? {}) !== JSON.stringify(found.keys ?? {})) {
        child.seen = undefined;
        this.rekeyed.add(child);
      }
      child.found = found;
      child.via = node.linked ? node : node.via;
      child.out = out.has(found.disk);
      if (child.out) {
        child.wrong = {
          code: 'unreadable-document',
          message: `${path} is a link in the file system that leads out of the project, and is not read.`,
          paths: [path],
          itemId: id,
        };
      }
      this.byId.set(id, child);
      children.push(child);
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
  /* What is wrong with a web page (spec 099; project-format.md, section 12), which is three files of its folder: its
     page.html or its page.css is not there, is empty, is no text, is larger than what is opened or holds a conflict;
     its page.html ends inside something or has one id on two sections; or its .adp names a section its page.html
     does not hold. The first that is found is said, with the file it is in: that file is repaired as text. */
  private async checkPage(node: Node): Promise<void> {
    const kind = this.kind(node);
    const own = node.found.own;
    if (node.out) {
      return;
    }
    const form = kind && folderOf(kind);
    const reader = kind && folderReaderOf(kind.type);
    if (!form || !reader || !own) {
      /* what was a page and is none now, as when its own .adp cannot be read, has nothing wrong as a page */
      if (node.seen !== undefined) {
        node.wrong = undefined;
      }
      node.seen = undefined;
      return;
    }
    const paths = form.files.map(name => join(node.path, name));
    const files = await Promise.all(
      paths.map(async path => {
        const file = await this.absolute(path).catch(ignored('workspace/project'));
        const about = file === undefined ? null : await stat(file).catch(() => null);
        return { path, file, about: about?.isFile() ? about : null };
      }),
    );
    /* the page is looked at again when one of its two files is another, or its .adp says another thing of it */
    const seen = [
      ...files.map(({ about }) => (about ? `${about.size}/${about.mtimeMs}` : '')),
      JSON.stringify(own.sections ?? []),
    ].join(' ');
    if (seen === node.seen) {
      return;
    }
    node.seen = seen;
    node.wrong = undefined;
    const unread = (path: string, why: string, asText = true): DiskError => ({
      code: 'unreadable-document',
      message: `${path} cannot be read. ${why}`,
      paths: [path],
      itemId: node.id,
      ...(asText ? { asText: true } : {}),
    });
    const texts: string[] = [];
    for (const { path, file, about } of files) {
      if (!file || !about) {
        /* no file is there to open as text: the file is put back */
        node.wrong = {
          code: 'unreadable-document',
          message: `"${node.found.name}" is a ${inSentence(kind.label)} and its file, ${path}, is not there.`,
          paths: [path],
          itemId: node.id,
        };
        return;
      }
      if (text.tooLarge(about.size)) {
        node.wrong = unread(path, text.TOO_LARGE, false);
        return;
      }
      /* a file of the page that is being written is read once it is filled (filled.ts) */
      const bytes = await this.readFilled(file).catch(() => null);
      const read = bytes ? text.read(bytes) : { notText: 'It is no longer there.' };
      if ('notText' in read) {
        node.wrong = unread(path, read.notText, false);
      } else if (hasConflictMarkers(read.text)) {
        node.wrong = conflictError(path, node.id);
      } else if (!read.text.trim()) {
        node.wrong = unread(path, 'It is empty.');
      }
      if (node.wrong || !('text' in read)) {
        return;
      }
      texts.push(read.text);
    }
    const page = reader.read(node.path, own, Object.fromEntries(form.files.map((name, at) => [name, texts[at]])));
    if ('unreadable' in page) {
      node.wrong = unread(join(node.path, page.unreadable), page.why);
    }
    /* what is wrong between the files is put right in either: the line is taken out, or the section is put back */
    else if ('error' in page) {
      node.wrong = {
        code: 'unreadable-document',
        message: page.error,
        paths: page.files.map(name => join(node.path, name)),
        itemId: node.id,
        asText: true,
      };
    }
  }
  /* The file an element is written in, which is looked at for what is wrong with it: its own, or, of one that wraps its
     folder (a .NET, Node.js or Rust project), the document in that folder; none for any other folder. */
  private writtenIn(node: Node): string | undefined {
    if (!node.found.folder) {
      return node.path;
    }
    const files = this.kind(node)?.storedFiles ?? [];
    const [document] = wrapsFolder(files) ? keptNames(files, this.calledOf(node)) : [];
    return document && (node.path ? `${node.path}/${document}` : document);
  }
  /* the element that is written in a file */
  private writtenAt(path: string): Node | undefined {
    const own = this.at(path);
    const node = own ?? this.at(path.slice(0, Math.max(path.lastIndexOf('/'), 0)));
    return node && this.writtenIn(node) === path ? node : undefined;
  }
  /* what is wrong with an element's own file: it holds a conflict, or it is not text; and what is wrong with a web
     page, which is the files of its folder */
  private async check(node: Node, folder?: string, again = false): Promise<void> {
    const path = this.writtenIn(node);
    if (path === undefined) {
      return this.checkPage(node);
    }
    if (node.out) {
      return;
    }
    let file: string;
    try {
      /* a file that was listed in a folder of the project and leads nowhere else is where its folder is */
      file =
        folder && !node.found.folder && !/[\\/]/.test(node.found.disk)
          ? join(folder, node.found.disk)
          : await this.absolute(path);
    } catch {
      return;
    }
    /* The file is opened once for what the system says of it and for what it holds. One that is being written is
       looked at once it is filled (filled.ts); one that is not read for what is wrong with it is not waited for. */
    const unasked = (seen: string): { size: number; changedMs: number; read: Looked } => ({
      size: 1,
      changedMs: 0,
      read: { seen },
    });
    /* a file that is no text is looked at by its start alone, which says what it is */
    const binary = !!this.kind(node)?.binary;
    let looked: Looked;
    try {
      looked = await filled<Looked>(
        async () => {
          let gone = false as boolean;
          const opened = await openToRead(file).catch((error: unknown) => {
            gone = (error as NodeJS.ErrnoException).code === 'ENOENT';
            return null;
          });
          try {
            /* A file that was taken away after its folder was listed is no other file: that it is gone is told once, by
               the next reading of the folder. */
            if (gone && node.seen !== undefined && !again) {
              return unasked(node.seen);
            }
            const about = await opened?.stat();
            const seen = about?.isFile() ? `${about.size}/${about.mtimeMs}` : '';
            /* what is wrong with a file that is an .adp of its own is said where its level is read, but for one that is
               YAML of its tool's document */
            if ((seen === node.seen && !again) || (node.found.adp && !textFormOf(node.found.kind))) {
              return unasked(seen);
            }
            if (!opened || !about?.isFile() || (!binary && text.tooLarge(about.size))) {
              return unasked(seen);
            }
            const most = binary ? Math.min(about.size, LOOKED_AT) : about.size;
            const bytes = new Uint8Array(most);
            const { bytesRead } = await opened.read(bytes, 0, most, 0);
            /* a file the system said holds something, and that is empty when it is read, is being emptied */
            if (about.size && !bytesRead) {
              this.heldAt.set(file, about.mtimeMs);
            }
            return {
              size: bytesRead,
              changedMs: about.mtimeMs,
              read: binary
                ? { seen, start: bytes.subarray(0, bytesRead) }
                : { seen, read: text.read(bytes.subarray(0, bytesRead)) },
            };
          } finally {
            await opened?.close();
          }
        },
        this.settles,
        undefined,
        { whole: this.heldAt, file },
      );
    } catch {
      return;
    }
    if (looked.seen === node.seen && !again) {
      return;
    }
    node.seen = looked.seen;
    node.wrong = undefined;
    /* what was found in it is found again, where it is still read */
    this.found.delete(path);
    const { read, start } = looked;
    if (start) {
      await this.findingsOf(path, node.id, this.kind(node)?.name, {
        start,
        ...(node.found.keys ? { keys: node.found.keys } : {}),
      });
    }
    if (!read) {
      return;
    }
    if ('notText' in read) {
      node.wrong = {
        code: 'unreadable-document',
        message: `${path} cannot be read. ${read.notText}`,
        paths: [path],
        itemId: node.id,
      };
    } else if (hasConflictMarkers(read.text)) {
      node.wrong = conflictError(path, node.id);
    } else {
      const why = this.unreadByTool(node, read.text);
      if (!why) {
        await this.findingsOf(path, node.id, this.kind(node)?.name, {
          text: read.text,
          ...(node.found.keys ? { keys: node.found.keys } : {}),
          ...this.besideReader(path),
        });
      }
      if (why) {
        node.wrong = {
          code: 'unreadable-document',
          message: `${path} cannot be read by its tool. ${why}`,
          paths: [path],
          itemId: node.id,
          asText: true,
        };
      }
    }
  }
  /* What keeps the tool of an element from reading its file, where its tool reads real files and is not the text
     editor: the file holds nothing, it is not JSON, or it is JSON and not what the tool reads, which the tool's own
     folder says (client/reads.ts). Each is said in its own words. A tool that reads the text of its file as it is reads
     any text. */
  private unreadByTool(node: Node, read: string): string | undefined {
    const kind = this.kind(node);
    if (!kind?.files || !kind.tool || kind.tool === 'code' || kind.text) {
      return undefined;
    }
    if (!read.trim()) {
      return 'It is empty.';
    }
    const form = textFormOf(kind.type);
    let document: unknown;
    try {
      document = form ? form.read(read) : JSON.parse(read);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      return form ? why : `It is not JSON: ${why}`;
    }
    const fault = userTools().reads[kind.name]?.(document);
    return fault ? `It is not what its tool reads: ${fault}.` : undefined;
  }
  /* Reads an element and everything under it. The files of a level are looked at side by side, a few at a time: each
     is a question or two to the system, and a folder of ten thousand of them is read in the time the system takes to
     answer, not in the time it takes to ask one after the other (SC-013). */
  private async deepFiles(node: Node): Promise<void> {
    await this.alone(() => this.check(node));
    const children = node.held?.children ?? [];
    if (node.found.folder && toolsAdded(node).length) {
      await this.alone(() => this.checkKept(node));
    }
    for (const file of children.filter(child => !child.found.folder && toolsAdded(child).length)) {
      await this.alone(() => this.checkKept(file));
    }
    const files = children.filter(child => !child.found.folder);
    const folder = files.length ? await this.holding(node.path).catch(ignored('workspace/project')) : undefined;
    for (let from = 0; from < files.length; from += SIDE_BY_SIDE) {
      /* nobody waits for the files of a large project yet: what a page asks for goes first (activity.ts) */
      if (this.givingWay && !this.awaited) {
        await quiet(this.givingWay);
      }
      await this.alone(() => Promise.all(files.slice(from, from + SIDE_BY_SIDE).map(file => this.check(file, folder))));
    }
    for (const child of children) {
      if (child.found.folder) {
        await this.deepFiles(child);
      }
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
  warnings(): Array<{ message: string; path: string; itemId?: string; error?: true; line?: number; column?: number }> {
    return [
      ...this.lacking.map(message => ({ message, path: message.split(' ')[0] })),
      ...[...this.found.entries()]
        .filter(([, one]) => this.byId.has(one.itemId))
        .sort(([a], [b]) => textOrder(a, b))
        .flatMap(([path, one]) =>
          one.messages.map(found =>
            typeof found === 'string'
              ? { message: found, path, itemId: one.itemId }
              : {
                  message: found.message,
                  path,
                  itemId: one.itemId,
                  ...(found.severity === 'error' ? { error: true as const } : {}),
                  ...(found.line ? { line: found.line } : {}),
                  ...(found.column ? { column: found.column } : {}),
                },
          ),
        ),
    ];
  }
  /* What the check of the tool of a kind finds wrong in the file of one of its documents, kept as warnings of the
     element: run whenever the file is another, whoever changed it. A check that fails says so, and stops nothing. */
  private async findingsOf(
    path: string,
    itemId: string,
    kind: string | undefined,
    file: {
      text?: string;
      start?: Uint8Array;
      document?: unknown;
      keys?: Readonly<Record<string, string>>;
      beside?: (path: string) => Promise<string | undefined>;
      besideBytes?: (path: string) => Promise<Uint8Array | undefined>;
    },
  ): Promise<void> {
    const checks = kind ? userTools().checks?.[kind] : undefined;
    /* an empty file is a document nothing was written of yet, which its tool reads as it starts */
    if (!checks || (file.document === undefined && !file.start && !file.text?.trim())) {
      this.found.delete(path);
      return;
    }
    let messages: readonly CheckFound[];
    try {
      let document = file.document;
      if (document === undefined && file.text !== undefined) {
        try {
          const form = textFormOf(this.kindNamed(present(kind, 'kind'))?.type ?? '');
          document = form ? form.read(file.text) : JSON.parse(file.text);
        } catch {
          /* a file that is not JSON is read by the check itself, as its tool reads it */
        }
      }
      messages = await checks({
        text: file.text ?? '',
        ...(file.start ? { start: file.start } : {}),
        name: path.split('/').pop() ?? path,
        ...(document !== undefined ? { document } : {}),
        ...(file.keys ? { keys: file.keys } : {}),
        ...(this.toolSettings.has(present(kind, 'kind'))
          ? {
              settings: present(
                this.toolSettings.get(present(kind, 'kind')),
                "this.toolSettings.get(present(kind, 'kind'))",
              ),
            }
          : {}),
        ...(file.beside ? { beside: file.beside } : {}),
        ...(file.besideBytes ? { besideBytes: file.besideBytes } : {}),
      });
    } catch (error) {
      messages = [`it could not be checked: ${error instanceof Error ? error.message : String(error)}`];
    }
    if (messages.length) {
      this.found.set(path, { itemId, messages });
    } else {
      this.found.delete(path);
    }
  }
  /* The files the tools without a kind keep of the items they were added to (ToolNamed.keeps): each checked by its tool,
     as the document of a kind is, and what is wrong in it is a warning of the item. */
  private async checkKept(node: Node): Promise<void> {
    const added = node.out ? [] : toolsAdded(node);
    const keepers = Object.entries(userTools().added ?? {});
    for (const ending of keptEndings()) {
      const path = keptOf(node, ending);
      const own = keepers.filter(([type, { name, keeps }]) => {
        return keeps === ending && added.includes(type) && userTools().checks?.[name];
      });
      const file = own.length ? await this.keptText(path) : undefined;
      this.found.delete(path);
      if (file !== undefined && hasConflictMarkers(file)) {
        this.found.set(path, {
          itemId: node.id,
          messages: [{ message: conflictError(path, node.id).message, severity: 'error' }],
        });
      } else if (file !== undefined) {
        /* tools that keep a file of one name each check it, and the one it is of finds what is wrong */
        for (const [, { name }] of own) {
          if (!this.found.has(path)) {
            await this.findingsOf(path, node.id, name, { text: file });
          }
        }
      }
    }
  }
  private async keptText(path: string): Promise<string | undefined> {
    try {
      const bytes = await readBytes(await this.absolute(path));
      const read = text.tooLarge(bytes.length) ? undefined : text.read(bytes);
      return read && !('notText' in read) ? read.text : undefined;
    } catch {
      return undefined;
    }
  }
  /* the element a tool keeps a file of, by the path of that file */
  private keptAt(path: string): Node | undefined {
    const cut = path.lastIndexOf('/');
    const level = this.at(cut < 0 ? '' : path.slice(0, cut));
    return keptEndings()
      .filter(ending => path.endsWith(ending))
      .flatMap(ending =>
        (level ? [level, ...(level.held?.children ?? [])] : []).filter(one => keptOf(one, ending) === path),
      )
      .at(0);
  }
  /* What a check of the element at a path reads of the files beside it (etalii.adp spec 120): a file by its path from
     the folder the element's file is in, as text (beside) or as its bytes (besideBytes), or undefined where it is not
     there, is no text where text is asked for, or would lie outside the project. Each file read is kept as one the element's findings follow: when it changes, the element is
     checked again (readers). */
  private besideReader(itemPath: string): {
    beside: (path: string) => Promise<string | undefined>;
    besideBytes: (path: string) => Promise<Uint8Array | undefined>;
  } {
    for (const readers of this.readers.values()) {
      readers.delete(itemPath);
    }
    const cut = itemPath.lastIndexOf('/');
    const folder = cut < 0 ? '' : itemPath.slice(0, cut);
    const bytesOf = async (relative: string): Promise<Uint8Array | undefined> => {
      const parts: string[] = folder ? folder.split('/') : [];
      for (const part of relative.split(/[\\/]/)) {
        if (!part || part === '.') {
          continue;
        }
        if (part === '..') {
          if (!parts.length) {
            return undefined;
          }
          parts.pop();
        } else {
          parts.push(part);
        }
      }
      const path = parts.join('/');
      if (!path) {
        return undefined;
      }
      if (!this.readers.has(path)) {
        this.readers.set(path, new Set());
      }
      present(this.readers.get(path), 'this.readers.get(path)').add(itemPath);
      try {
        return await readBytes(await this.absolute(path));
      } catch {
        return undefined;
      }
    };
    return {
      beside: async relative => {
        const bytes = await bytesOf(relative);
        if (!bytes || text.tooLarge(bytes.length)) {
          return undefined;
        }
        const read = text.read(bytes);
        return 'notText' in read ? undefined : read.text;
      },
      besideBytes: bytesOf,
    };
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
    const { found } = node;
    const held = await this.heldOf(node);
    const link = this.isLink(node) ? found.own?.link : undefined;
    /* A link shows as the element it leads to: of its kind, taking what it takes. Its id and its name are its own,
       and its icon and the colour of that where one was chosen for it. */
    const led = node.linked?.settings;
    const kind = this.kind(node);
    /* a kind no tool here knows shows as a file or as a group, and is an error of the element */
    const shown = kind ?? this.byType.get(found.folder ? GROUP_TYPE : FILE_TYPE);
    const element = {
      name: found.name,
      folder: found.folder && !!found.own,
      kept: { suffix: kind?.storedSuffix ?? '', files: kind?.storedFiles ?? [], inside: false },
    };
    /* the files it is kept as, by their names in its folder */
    const kept = keptNames(kind?.storedFiles ?? [], this.calledOf(node));
    const item: ItemInit = {
      id: node.id,
      name: found.name,
      kind: shown?.name ?? '',
      parentId: node.parent?.id ?? '',
      /* a kind kept as the files of a folder holds what is under it, and one that wraps its folder (a .NET project)
         holds it also while it is empty */
      container: !!held && (!kind?.storedFiles.length || wrapsFolder(kind.storedFiles) || held.children.length > 0),
      children: (held?.children ?? []).map(child => child.id),
      childCount: held?.children.length ?? 0,
      icon: found.icon ?? led?.icon ?? '',
      colour: found.colour ?? led?.colour ?? '',
      /* the keys its kind lets its entry carry, as the version of NVG a NATO Vector Graphics file is read as */
      ...(found.keys ? { entryKeys: { ...found.keys } } : {}),
      tools: toolsAdded(node),
      accepts: ((led ?? found.own)?.accepts ?? []).flatMap(type => this.byType.get(typeOf(type))?.name ?? []),
      file: !node.parent || found.disk === diskOf(element) ? '' : found.disk,
      files: (held?.files ?? []).filter(
        name => !kept.includes(name) && name !== IGNORE_FILE && name !== ATTRIBUTES_FILE,
      ),
      flows: (held?.settings.canvas ?? []).filter(isFlow).map(flow => ({ fromId: flow.from, toId: flow.to })),
      path: node.path,
      entered: found.entered,
    };
    if (link) {
      const followed = node.linked?.followed;
      item.link = {
        repository: link.repository,
        ref: link.ref ?? '',
        root: link.root ?? '',
        refs: followed?.refs ?? node.linked?.refs ?? [],
        resolved: followed?.commit.slice(0, SHORT) ?? '',
        editable: leadsToOwn(node),
        called: node.linked?.called ?? '',
      };
    }
    if (node.via) {
      item.fromLink = node.via.id;
    }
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
    const levels: LevelInit[] = [];
    for (const node of this.all()) {
      const held = node.held;
      if (!held) {
        continue;
      }
      const { settings, user } = held;
      const view = user?.view ?? settings.view;
      const showAll = user?.showAllFiles ?? settings.showAllFiles;
      const layout = settings.canvas.filter(isPlace);
      const notes = settings.canvas.filter(isNote);
      if (!view && showAll === undefined && !layout.length && !notes.length && !user?.canvas.length) {
        continue;
      }
      const level: LevelInit = {
        itemId: node.id,
        view: view ? VIEW[view] : ViewMode.UNSPECIFIED,
        layout: layout.map(place => ({ itemId: place.place, x: place.x, y: place.y })),
        ownLayout: (user?.canvas ?? []).map(place => ({ itemId: place.place, x: place.x, y: place.y })),
        notes: notes.map(note => ({
          id: note.note,
          of: note.of ?? '',
          box: note.box,
          colour: note.colour,
          text: note.text,
          author: note.by,
          addedAt: note.at,
        })),
      };
      if (showAll !== undefined) {
        level.showAll = showAll;
      }
      levels.push(level);
    }
    return levels;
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
      if (!next) {
        break;
      }
      node = next;
    }
    return node;
  }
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
    const now = new Map<string, Record<string, unknown>>();
    for (const [key, text] of Object.entries(values)) {
      const [, kind, name] = /^toolSettings\.([^.]+)\.(.+)$/.exec(key) ?? [];
      if (!kind || !name) {
        continue;
      }
      try {
        now.set(kind, { ...now.get(kind), [name]: JSON.parse(text) as unknown });
      } catch {
        /* a value that is not JSON is set by no level */
      }
    }
    const said = (settings: ReadonlyMap<string, Readonly<Record<string, unknown>>>, kind: string): string =>
      JSON.stringify(settings.get(kind) ?? {});
    const changed = new Set(
      [...new Set([...now.keys(), ...this.toolSettings.keys()])].filter(
        kind => said(now, kind) !== said(this.toolSettings, kind),
      ),
    );
    this.toolSettings = now;
    if (!changed.size) {
      return false;
    }
    for (const node of this.byId.values()) {
      const kind = this.kind(node)?.name;
      if (!kind || !changed.has(kind) || node.found.folder) {
        continue;
      }
      node.seen = undefined;
      this.rekeyed.add(node);
    }
    return true;
  }
  /* The tools of these kinds are others now, as when the project runs another version of one, switched one off or on,
     or one was loaded anew: the documents of those kinds are read and checked again by the next refresh, with the tool
     that runs now. Answers whether there are any. */
  useTools(kinds: ReadonlySet<string>): boolean {
    let any = false;
    for (const node of this.byId.values()) {
      const kind = this.kind(node)?.name;
      if (!kind || !kinds.has(kind) || node.found.folder) {
        continue;
      }
      node.seen = undefined;
      this.rekeyed.add(node);
      any = true;
    }
    return any;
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
      /* the elements there were before: one of them that is at another path afterwards was renamed or moved, and
         whoever has it open holds its file as it was */
      const known = new Set(this.byId.keys());
      for (const given of paths) {
        /* a folder that is named as a whole: nothing says which of its files changed */
        const whole = given === '.' || given.endsWith('/.');
        const path = whole ? given.slice(0, -1).replace(/\/$/, '') : given;
        if (whole) {
          folders.add(path);
        } else {
          touched.add(path);
        }
        const level = (whole ? this.at(path) : undefined) ?? this.levelAt(path);
        again.add(level);
        /* a folder says its own name and kind in its own .adp, and the level above reads that */
        if (level.parent) {
          again.add(level.parent);
        }
      }
      /* nothing named and no file to check again with other keys or settings of its tool is nothing to read */
      if (!again.size && !this.rekeyed.size) {
        return differences;
      }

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
        } else {
          this.rootErrors = [
            {
              code: 'unreadable-settings',
              message: own ? `${SETTINGS_FILE} cannot be read. ${own.error}` : `The folder has no ${SETTINGS_FILE}.`,
              paths: [SETTINGS_FILE],
              itemId: this.root.id,
            },
          ];
        }
      }

      const candidates = new Set<Node>();
      const fresh: Node[] = [];
      /* the web pages whose own .adp reads as another than before */
      const pages = new Set<Node>();
      /* a level after the one above it, which may have read its settings anew */
      const queue = [...again].sort((a, b) => a.path.length - b.path.length);
      for (const node of queue) {
        candidates.add(node);
        if (this.byId.get(node.id) !== node) {
          continue;
        }
        if (node.linked) {
          /* A link that still leads where it led shows as the .adp there reads now. One that names another place, that
             could not be followed, or whose folder is another by now is followed anew: what was under it is gone, and
             what is under it now is new. */
          const { followed, named, stale } = node.linked;
          const same = this.isLink(node) && named === JSON.stringify(node.found.own?.link ?? null) && !stale;
          const kept = same && followed ? await textOf(onDisk(followed.folder, SETTINGS_FILE)) : null;
          const read = kept === null ? undefined : readSettings(kept);
          if (read && !('error' in read) && typeOf(read.settings.kind) !== LINK) {
            node.linked.settings = read.settings;
          } else {
            for (const child of node.held?.children ?? []) {
              differences.removed.push(child);
              this.forget(child);
            }
            node.held = undefined;
            if (this.isLink(node)) {
              await this.follow(node);
              const now = await this.heldOf(node);
              for (const child of now?.children ?? []) {
                candidates.add(child);
                fresh.push(child);
              }
            } else {
              this.unlinked(node);
            }
            continue;
          }
        }
        if (!node.held) {
          continue;
        }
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
        const paged = new Set(was.children.filter(child => this.paged(child)));
        const now = await this.read(node, was);
        node.held = now;
        const kept = new Set(now.children);
        for (const child of was.children) {
          if (!kept.has(child)) {
            differences.removed.push(child);
            this.forget(child);
          }
        }
        /* an element that left one level and is in another under the id it had was moved, and is not gone */
        for (const child of now.children) {
          candidates.add(child);
          /* a page whose own .adp reads as another, or is not read any more, and what is a page from now on */
          if (
            (paged.has(child) || this.paged(child)) &&
            settings.has(child) &&
            settings.get(child) !== JSON.stringify(child.found.own ?? null)
          ) {
            pages.add(child);
          }
          if (!settings.has(child)) {
            fresh.push(child);
          } else if (again.has(child)) {
            continue;
          } else if (child.held && settings.get(child) !== JSON.stringify(child.found.own ?? null)) {
            queue.push(child);
          }
          /* a link that could not be followed is tried again when its own file is another, when it was said to be
             followed anew, and when its folder is read again as a whole */
          else if (
            child.linked &&
            !child.held &&
            (child.linked.stale ||
              settings.get(child) !== JSON.stringify(child.found.own ?? null) ||
              folders.has(node.path))
          ) {
            queue.push(child);
          }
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
          if (this.scanned) {
            await this.check(node);
          }
          /* a file that was not there before is told as an item, and nobody has it open, unless it is an element
             there was, under another name or in another level; one that is as it was when it was last looked at
             holds the text it held */
          if ((!fresh.includes(node) || known.has(node.id)) && (seen === undefined || node.seen !== seen)) {
            differences.stale.push(node);
          }
        } else if (!node && !gone(path)) {
          differences.files = true;
          /* a kind that is kept as the files of a folder has its document in one of them */
          const cut = path.lastIndexOf('/');
          const owner = this.at(cut < 0 ? '' : path.slice(0, cut));
          if (
            owner &&
            keptNames(this.kind(owner)?.storedFiles ?? [], this.calledOf(owner)).includes(path.slice(cut + 1))
          ) {
            differences.stale.push(owner);
            /* and what is wrong with it may be another: a web page is its files */
            if (this.scanned) {
              await this.check(owner);
            }
          }
        }
      }
      /* an element whose check read a file that changed is checked again, though its own file is as it was */
      if (this.scanned) {
        /* and so is what a tool keeps of an element: where that file changed, or the .adp that says which tools it has */
        for (const path of touched) {
          const cut = path.lastIndexOf('/');
          const own = path.slice(cut + 1) === SETTINGS_FILE ? this.at(path.slice(0, Math.max(cut, 0))) : undefined;
          const kept = own ? [own, ...(own.held?.children ?? [])] : [this.keptAt(path)];
          for (const node of kept) {
            if (node) {
              await this.checkKept(node);
            }
          }
        }
        for (const path of touched) {
          for (const reader of [...(this.readers.get(path) ?? [])]) {
            const node = this.writtenAt(reader);
            if (node && !touched.has(reader)) {
              await this.check(node, undefined, true);
            }
          }
        }
      }
      /* a web page whose .adp says another thing of it is another page: a line of sections is a part of its document,
         and one whose .adp cannot be read has none */
      for (const page of pages) {
        if (this.byId.get(page.id) !== page || fresh.includes(page)) {
          continue;
        }
        if (this.scanned) {
          await this.check(page);
        }
        if (!differences.stale.includes(page)) {
          differences.stale.push(page);
        }
      }
      /* of a folder that was read again as a whole, the files are looked at one by one */
      for (const path of folders) {
        const level = this.at(path);
        if (!level?.held) {
          continue;
        }
        for (const child of level.held.children) {
          if (child.found.folder || fresh.includes(child)) {
            continue;
          }
          const seen = child.seen;
          await this.check(child);
          if (seen !== undefined && child.seen !== seen) {
            differences.stale.push(child);
          }
        }
        /* and so is the document of one that wraps the folder */
        if (this.writtenIn(level) !== undefined) {
          const seen = level.seen;
          await this.check(level);
          if (seen !== undefined && level.seen !== seen && !differences.stale.includes(level)) {
            differences.stale.push(level);
          }
        }
        const beside = await this.beside(level);
        if (level.held.beside !== undefined && level.held.beside !== beside) {
          differences.files = true;
        }
        level.held.beside = beside;
      }
      /* a file whose entry has other keys now, as another version of NVG, or whose tool's settings are other ones, is
         checked again, though its text is not another */
      for (const node of [...this.rekeyed]) {
        this.rekeyed.delete(node);
        if (this.scanned && this.byId.get(node.id) === node && !fresh.includes(node)) {
          await this.check(node);
        }
      }
      /* An element there was that is at another path now was renamed or moved, and its own file may say another
         thing than the one whoever has it open holds. It is told whichever of its paths was named here: what watches
         the folder hears of a file in parts, and may name the path the element had before the one it has now, and by
         then the folder is read as it is. */
      /* So is an element that was gone and is there again, with the folder it is in or by itself: it is told as an
         item, and whoever held its file, or held that there was none, is told that the file is another. */
      const thereAgain = (node: Node): void => {
        const back = this.left.delete(node.id);
        if ((back || known.has(node.id)) && !node.found.folder && !differences.stale.includes(node)) {
          differences.stale.push(node);
        }
      };
      for (const node of fresh) {
        thereAgain(node);
      }
      if (this.scanned) {
        for (const node of fresh) {
          await this.heldOf(node);
          await this.check(node);
          const under = [...(node.held?.children ?? [])];
          for (const child of under) {
            if (this.left.has(child.id)) {
              thereAgain(child);
            }
            await this.heldOf(child);
            await this.check(child);
            under.push(...(child.held?.children ?? []));
          }
        }
      }

      for (const node of candidates) {
        if (this.byId.get(node.id) !== node) {
          continue;
        }
        const before = node.made;
        /* an element nobody was sent is made when somebody asks for it */
        if (before === undefined && !fresh.includes(node)) {
          continue;
        }
        await this.make(node);
        if (node.made !== before) {
          differences.upserted.push(node);
        }
      }
      differences.levels = true;
      await this.rooted();
      if (this.scanned && again.has(this.root)) {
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
}
