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
import { Roots } from './files/paths';
import { type Differences, type ItemInit, type LevelInit, type Node, type ProjectForm, SOLUTION } from './nodes';
import type { CatalogueSnapshot, Kind } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { type DiskError, settingsPath } from '../../disk/errors';
import { itemOf, levelOf } from './project/item';
import { Refresh } from './project/refresh';
import type { Refreshed } from './project/refreshed';
import type { Settles } from './filled';
import { type Where, whereOf } from './files/where';
import type { Links } from './files/links/links-class';
import { toolOf as typeOf } from '../../platform/kind';
import { Refused } from '../../storage/backend';
import { SETTINGS_FILE } from '../../storage/rules/names-and-paths';
import { type Followed, NotFollowed } from './files/links';
import { takenBy } from '../../disk/project';
import { FILE_TYPE, GROUP_TYPE } from '../../loader/system';
import '../catalogue/entry-keys';
import { ProjectReading } from './project/project-reading';
import { checksApart } from './checks/ask-check';
import { heldFor } from './project/file-checks';
import { ignored } from '../../log';

/* how long the page that opens a project waits for the checks of its files */
const SHOWN_MS = 300;

/* whether what a link shows is not what it leads to now: one that reads the same commit is read anew all the same where
   the repository has other branches now */
const outdated = ({ linked }: Node, now: Followed): boolean =>
  linked?.followed?.commit !== now.commit ||
  JSON.stringify(linked.followed.heads) !== JSON.stringify(now.heads) ||
  !!linked.error;

/* A project as it is on disk: its folders, the links it follows, and the items its files hold for each kind. */
export class DiskProject extends ProjectReading {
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
    super(id, folder, where, catalogue, roots, links, settles, as);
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
      .then(() => this.checks.settled())
      .then(() => {
        this.known = this.wrong();
      }));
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
  /* What a change waits for before it is made: the levels, and, of the file that is written, what is wrong with that
     file. Where the files are checked beside the service the others are not waited for, of which there may be many. */
  async changeable(path?: string): Promise<void> {
    if (!checksApart()) {
      return this.ready();
    }
    await this.levelsRead();
    const node = path === undefined ? undefined : this.checks.writtenAt(path);
    if (node && path !== undefined) {
      if (node.seen === undefined) {
        await this.alone(() => this.checks.check(node));
      }
      await this.checks.settledOf(path);
    }
  }
  /* What the page that opens it waits for: as `ready`, but where the files are checked beside the service for no longer
     than a moment. What is wrong in those that were not checked by then is told once they were. */
  async shown(): Promise<void> {
    const ready = this.ready();
    if (!checksApart()) {
      return ready;
    }
    if (await heldFor(ready, SHOWN_MS)) {
      ready.then(() => this.toldLater?.()).catch(ignored('workspace/project'));
    }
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
  /* the folder of every level that was read, each named as a whole (`refresh`) */
  readFolders(): string[] {
    const under = (node: Node): string[] =>
      node.held ? [node.path ? node.path + '/.' : '.', ...node.held.children.flatMap(under)] : [];
    return under(this.root);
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
    return this.leveled(node);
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
      if (kinds.has(this.kind(node)?.name ?? '') && this.checks.writtenIn(node) !== undefined) {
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
      const settled = this.checks.fromHere();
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
      await settled();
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
      isLevel: node => this.leveled(node),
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
