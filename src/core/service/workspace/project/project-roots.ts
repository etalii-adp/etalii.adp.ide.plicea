/* The folders a project on disk is made of, and where the ones it links to stand. */
import { Roots } from '../files/paths';
import { LINK, type Node, type ProjectForm, leadsToOwn, readOnly, readThrough } from '../nodes';
import type { KindOnDisk } from '../../../disk/level';
import type { CatalogueSnapshot, Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import type { DiskError } from '../../../disk/errors';
import type { GivingWay } from '../../calls/activity';
import { FileChecks } from './file-checks';
import type { Settles, Whole } from '../filled';
import { type Where, textOf } from '../files/where';
import type { Links } from '../files/links/links-class';
import { toolOf as typeOf } from '../../../platform/kind';
import { ignored } from '../../../log';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules/names-and-paths';
import { Refused } from '../../../storage/backend';
import { type Followed, NotFollowed, type Place } from '../files/links';
import type { KeptLink, Settings } from '../../../platform/adp-file';
import { basename, join as onDisk } from 'node:path';
import { readSettings } from '../../../disk/write-settings';
import { readdir } from '../../../files';
import { textOrder } from '../../../platform/texts/order';

/** The folders a project on disk is made of, and where the ones it links to stand. */
export abstract class ProjectRoots {
  abstract at(path: string): Node | undefined;
  abstract kind(node: Node): Kind | undefined;
  abstract kindNamed(name: string): Kind | undefined;
  abstract kindOfType(type: string): Kind | undefined;
  abstract readFilled(file: string): Promise<Uint8Array>;
  protected roots: Roots;
  /* the links that were followed, by where each is from the project's root folder */
  protected readonly mounts = new Map<string, Node>();
  private rootedAt = '';
  protected kinds: readonly KindOnDisk[] = [];
  protected byType = new Map<string, Kind>();
  protected byName = new Map<string, Kind>();
  protected defaults: string[] = [];
  protected readonly byId = new Map<string, Node>();
  /* the settings files that hold the markers of a conflict */
  protected readonly conflicted = new Set<string>();
  protected rootErrors: DiskError[] = [];
  /* what the root folder's own files lack, in words */
  protected lacking: string[] = [];
  /* the root's .gitignore and .gitattributes as they were last read */
  protected rootFiles: { ignore?: string | undefined; attributes?: string | undefined } = {};
  /* what happened to the project's files that the person did not do, in words: a change that was taken back */
  readonly notices: string[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  protected scanned?: Promise<void>;
  /* Of a large project read in the background, how long its files gave way to what pages asked for; and whether anybody
     waits for them, who is not kept waiting by that */
  protected givingWay?: GivingWay;
  protected awaited = false;
  protected levelsOnce?: Promise<void>;
  protected known = '';
  /* what is wrong with the files of its elements, and what the checks of the tools find in them */
  protected readonly checks: FileChecks;
  /** Told when a check that was let go ended and what is wrong in the project is another for it, where whoever opened
      the project listens. */
  toldLater?: () => void;
  /* a check that was let go ended (FileChecks) */
  checkedLater(): void {
    const wrong = this.wrong();
    if (wrong !== this.known) {
      this.known = wrong;
      this.toldLater?.();
    }
  }
  protected abstract wrong(): string;
  /* the files whose entry was read again with other keys, which are checked again once their level is read */
  protected readonly rekeyed = new Set<Node>();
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
  protected readonly links?: Links | undefined;
  /* how long a change takes to settle, for a file that is being written (filled.ts) */
  readonly settles?: Settles | undefined;
  /* what a project that is no solution of the user portal is: the data folder of the administration portal */
  readonly as: ProjectForm;
  protected constructor(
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
  /* ---- reading ------------------------------------------------------------------------------------------------- */

  /* one thing at a time: a level is not read while the same level is read again for a change */
  protected alone<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run, run);
    this.queue = next.catch(ignored('workspace/project'));
    return next;
  }
  /* The folder a path from the project's root is read from, and the path from there: the folder a link leads to for
     what is under the link, and the project's root folder for everything else. A link's own settings files are where
     the link is. */
  protected placed(path: string): { folder: string; rest: string; link?: Node } {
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
  protected holding(path: string): Promise<string> {
    const followed = this.mounts.get(path)?.linked?.followed;
    return followed ? Promise.resolve(followed.folder) : this.absolute(path);
  }
  /* the folders the project is read from: its own, and the one each link leads to */
  protected async rooted(): Promise<void> {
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
  protected async led(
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
  protected unlinked(node: Node): void {
    if (this.mounts.get(node.path) === node) {
      this.mounts.delete(node.path);
    }
    node.linked = undefined;
  }
  /* ---- reading again --------------------------------------------------------------------------------------------- */

  /* The files there were and are gone. One of them that is there again is a file that was not there before to this
     reading, and is another file to whoever had it open: a page holds it as it was, or as a file that is not there. */
  protected readonly left = new Set<string>();
}
