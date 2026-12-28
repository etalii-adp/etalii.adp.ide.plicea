/* The folders of a project read again after paths in them changed, and what differs from what was read before. One
   Refresh is one such reading: it names what the paths touch, reads the levels again, looks at the files that may be
   others, and makes the items anew, in that order. */
import { join as onDisk } from 'node:path';
import type { Settings } from '../../../platform/adp-file';
import { readSettings } from '../../../disk/write-settings';
import { toolOf as typeOf } from '../../../platform/kind';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { SETTINGS_FILE, keptNames } from '../../../storage/rules/names-and-paths';
import { type Differences, type Held, LINK, type Linked, type Node, levelAt } from '../nodes';
import { textOf } from '../files/where';
import type { FileChecks } from './file-checks';

/** What a refresh reads and changes of its project (project.ts). */
export interface Refreshed {
  readonly root: Node;
  readonly checks: FileChecks;
  /* the ids there were before: an element of one of them that is at another path afterwards was renamed or moved, and
     whoever has it open holds its file as it was */
  readonly known: ReadonlySet<string>;
  /* the ids of the files that were there and are gone, and the elements that are to be checked again */
  readonly left: Set<string>;
  readonly rekeyed: Set<Node>;
  /* true once the files of the project were looked at, or are being */
  scanned: () => boolean;
  node: (id: string) => Node | undefined;
  at: (path: string) => Node | undefined;
  kind: (node: Node) => Kind | undefined;
  calledOf: (node: Node) => string;
  isLink: (node: Node) => boolean;
  isLevel: (node: Node) => boolean;
  /* true for an element kept as the files of its folder (a web page) */
  paged: (node: Node) => boolean;
  heldOf: (node: Node) => Promise<Held | undefined>;
  read: (node: Node, was: Held) => Promise<Held>;
  /* the size and the moment of the files a level has beside its elements */
  beside: (node: Node) => Promise<string>;
  follow: (link: Node) => Promise<void>;
  unlinked: (node: Node) => void;
  forget: (node: Node) => void;
  make: (node: Node) => Promise<unknown>;
}

/* an element's own .adp as one text, to tell whether it reads as another */
const ownOf = (node: Node): string => JSON.stringify(node.found.own ?? null);
const parentOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

/** One reading of the folders that hold the paths that were named, and what differs after it. */
export class Refresh {
  readonly differences: Differences = {
    upserted: [],
    removed: [],
    stale: [],
    files: false,
    levels: false,
    errors: false,
  };
  private readonly project: Refreshed;
  /* what was named: the levels to read again, the paths by themselves, and the folders named as a whole */
  private readonly again = new Set<Node>();
  private readonly touched = new Set<string>();
  private readonly folders = new Set<string>();
  /* the levels still to be read again: one after the one above it, which may have read its settings anew */
  private readonly queue: Node[] = [];
  /* the elements that may be made of other things now, the ones that were not there before, and the web pages whose own
     .adp reads as another than before */
  private readonly candidates = new Set<Node>();
  private readonly fresh = new Set<Node>();
  private readonly pages = new Set<Node>();

  constructor(project: Refreshed, paths: Iterable<string>) {
    this.project = project;
    for (const path of paths) {
      this.name(path);
    }
  }
  private name(given: string): void {
    /* a folder that is named as a whole: nothing says which of its files changed */
    const whole = given === '.' || given.endsWith('/.');
    const path = whole ? given.slice(0, -1).replace(/\/$/, '') : given;
    (whole ? this.folders : this.touched).add(path);
    const level = (whole ? this.project.at(path) : undefined) ?? levelAt(this.project.root, path);
    this.again.add(level);
    /* a folder says its own name and kind in its own .adp, and the level above reads that */
    if (level.parent) {
      this.again.add(level.parent);
    }
  }
  /* nothing named and no file to check again with other keys or settings of its tool is nothing to read */
  empty(): boolean {
    return !this.again.size && !this.project.rekeyed.size;
  }
  /* whether the root's own level is read again, and its .adp with it, which no level above it reads */
  ofRoot(): boolean {
    return this.again.has(this.project.root);
  }
  /* true for an element that is still the one of its id */
  private there(node: Node): boolean {
    return this.project.node(node.id) === node;
  }

  /* reads again what was named, once the root's own .adp was read */
  async run(): Promise<void> {
    await this.readLevels();
    const gone = this.differences.removed.map(node => node.path);
    this.differences.removed = this.differences.removed.filter(node => !this.project.node(node.id));
    await this.lookAtTouched(gone);
    if (this.project.scanned()) {
      await this.lookAtReaders();
    }
    await this.lookAtPages();
    for (const path of this.folders) {
      await this.lookAtFolder(path);
    }
    await this.lookAtRekeyed();
    await this.lookAtFresh();
    await this.makeItems();
    this.differences.levels = true;
  }

  /* ---- the levels ----------------------------------------------------------------------------------------------- */

  private async readLevels(): Promise<void> {
    this.queue.push(...[...this.again].sort((a, b) => a.path.length - b.path.length));
    for (const node of this.queue) {
      this.candidates.add(node);
      if (this.there(node) && (await this.leadsAsItDid(node)) && node.held) {
        await this.readLevel(node, node.held);
      }
    }
  }
  /* what was under an element is gone */
  private drop(node: Node): void {
    for (const child of node.held?.children ?? []) {
      this.remove(child);
    }
    node.held = undefined;
  }
  private remove(node: Node): void {
    this.differences.removed.push(node);
    this.project.forget(node);
  }
  /* A link that still leads where it led shows as the .adp there reads now. One that names another place, that could
     not be followed, or whose folder is another by now is followed anew: what was under it is gone, and what is under
     it now is new. True for every other element, whose level is read as it is. */
  private async leadsAsItDid(node: Node): Promise<boolean> {
    if (!node.linked) {
      return true;
    }
    const settings = await this.ledTo(node, node.linked);
    if (settings) {
      node.linked.settings = settings;
      return true;
    }
    this.drop(node);
    if (!this.project.isLink(node)) {
      this.project.unlinked(node);
      return false;
    }
    await this.project.follow(node);
    const now = await this.project.heldOf(node);
    for (const child of now?.children ?? []) {
      this.candidates.add(child);
      this.fresh.add(child);
    }
    return false;
  }
  /* the .adp of the folder a link leads to, where it still leads there and to a project */
  private async ledTo(node: Node, { followed, named, stale }: Linked): Promise<Settings | undefined> {
    const same = this.project.isLink(node) && named === JSON.stringify(node.found.own?.link ?? null) && !stale;
    const kept = same && followed ? await textOf(onDisk(followed.folder, SETTINGS_FILE)) : null;
    const read = kept === null ? undefined : readSettings(kept);
    return read && !('error' in read) && typeOf(read.settings.kind) !== LINK ? read.settings : undefined;
  }
  private async readLevel(node: Node, was: Held): Promise<void> {
    if (!this.project.isLevel(node)) {
      /* it holds no level any more: its own .adp is gone, cannot be read, or is a link's now */
      this.drop(node);
      return;
    }
    const before = new Map(was.children.map(child => [child, { own: ownOf(child), paged: this.project.paged(child) }]));
    const now = await this.project.read(node, was);
    node.held = now;
    const kept = new Set(now.children);
    for (const child of was.children) {
      if (!kept.has(child)) {
        this.remove(child);
      }
    }
    /* an element that left one level and is in another under the id it had was moved, and is not gone */
    for (const child of now.children) {
      this.candidates.add(child);
      const had = before.get(child);
      if (!had) {
        this.fresh.add(child);
        continue;
      }
      const other = had.own !== ownOf(child);
      /* a page whose own .adp reads as another, or is not read any more, and what is a page from now on */
      if (other && (had.paged || this.project.paged(child))) {
        this.pages.add(child);
      }
      if (this.asksReading(child, other, this.folders.has(node.path))) {
        this.queue.push(child);
      }
    }
  }
  /* Whether the level of an element is read again with the one it is in: where its own .adp is another. A link that
     could not be followed is tried again then too, when it was said to be followed anew, and when its folder is read
     again as a whole. */
  private asksReading(child: Node, other: boolean, whole: boolean): boolean {
    if (this.again.has(child)) {
      return false;
    }
    return child.held ? other : !!child.linked && (!!child.linked.stale || other || whole);
  }

  /* ---- the files ------------------------------------------------------------------------------------------------ */

  /* the file of an element is another to whoever has it open */
  private stale(node: Node): void {
    if (!this.differences.stale.includes(node)) {
      this.differences.stale.push(node);
    }
  }
  /* the files that changed: an element's own, whose text may be another, or one beside the elements. gone is where an
     element was: a path there that is no element now is of what is gone, and no file beside elements. */
  private async lookAtTouched(gone: readonly string[]): Promise<void> {
    for (const path of this.touched) {
      const node = this.project.at(path);
      if (node) {
        await this.lookAtOwn(node);
      } else if (!gone.some(was => path === was || path.startsWith(was + '/'))) {
        await this.lookBeside(path);
      }
    }
  }
  private async lookAtOwn(node: Node): Promise<void> {
    if (node.found.folder) {
      return;
    }
    const seen = node.seen;
    if (this.project.scanned()) {
      await this.project.checks.check(node);
    }
    /* a file that was not there before is told as an item, and nobody has it open, unless it is an element there was,
       under another name or in another level; one that is as it was when it was last looked at holds the text it
       held */
    if ((!this.fresh.has(node) || this.project.known.has(node.id)) && (seen === undefined || node.seen !== seen)) {
      this.differences.stale.push(node);
    }
  }
  private async lookBeside(path: string): Promise<void> {
    this.differences.files = true;
    /* a kind that is kept as the files of a folder has its document in one of them */
    const owner = this.project.at(parentOf(path));
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (
      !owner ||
      !keptNames(this.project.kind(owner)?.storedFiles ?? [], this.project.calledOf(owner)).includes(name)
    ) {
      return;
    }
    this.differences.stale.push(owner);
    /* and what is wrong with it may be another: a web page is its files */
    if (this.project.scanned()) {
      await this.project.checks.check(owner);
    }
  }
  /* An element whose check read a file that changed is checked again, though its own file is as it was; and so is what a
     tool keeps of an element: where that file changed, or the .adp that says which tools it has. */
  private async lookAtReaders(): Promise<void> {
    const { checks } = this.project;
    for (const path of this.touched) {
      for (const node of this.keepers(path)) {
        await checks.checkKept(node);
      }
    }
    for (const path of this.touched) {
      for (const reader of checks.beside.readersOf(path)) {
        const node = this.touched.has(reader) ? undefined : checks.writtenAt(reader);
        if (node) {
          await checks.check(node, undefined, true);
        }
      }
    }
  }
  /* the elements whose tools may keep another file after a path changed */
  private keepers(path: string): Node[] {
    const own = path.slice(path.lastIndexOf('/') + 1) === SETTINGS_FILE ? this.project.at(parentOf(path)) : undefined;
    if (own) {
      return [own, ...(own.held?.children ?? [])];
    }
    const node = this.project.checks.keptAt(path);
    return node ? [node] : [];
  }
  /* a web page whose .adp says another thing of it is another page: a line of sections is a part of its document, and
     one whose .adp cannot be read has none */
  private async lookAtPages(): Promise<void> {
    for (const page of this.pages) {
      if (!this.there(page) || this.fresh.has(page)) {
        continue;
      }
      if (this.project.scanned()) {
        await this.project.checks.check(page);
      }
      this.stale(page);
    }
  }
  /* of a folder that was read again as a whole, the files are looked at one by one */
  private async lookAtFolder(path: string): Promise<void> {
    const level = this.project.at(path);
    if (!level?.held) {
      return;
    }
    for (const child of level.held.children) {
      if (!child.found.folder && !this.fresh.has(child)) {
        await this.lookAgain(child);
      }
    }
    /* and so is the document of one that wraps the folder */
    if (this.project.checks.writtenIn(level) !== undefined) {
      await this.lookAgain(level);
    }
    const beside = await this.project.beside(level);
    if (level.held.beside !== undefined && level.held.beside !== beside) {
      this.differences.files = true;
    }
    level.held.beside = beside;
  }
  private async lookAgain(node: Node): Promise<void> {
    const seen = node.seen;
    await this.project.checks.check(node);
    if (seen !== undefined && node.seen !== seen) {
      this.stale(node);
    }
  }
  /* a file whose entry has other keys now, as another version of NVG, or whose tool's settings are other ones, is
     checked again, though its text is not another */
  private async lookAtRekeyed(): Promise<void> {
    for (const node of [...this.project.rekeyed]) {
      this.project.rekeyed.delete(node);
      if (this.project.scanned() && this.there(node) && !this.fresh.has(node)) {
        await this.project.checks.check(node);
      }
    }
  }
  /* An element there was that is at another path now was renamed or moved, and its own file may say another thing than
     the one whoever has it open holds. It is told whichever of its paths was named here: what watches the folder hears
     of a file in parts, and may name the path the element had before the one it has now, and by then the folder is read
     as it is.
     So is an element that was gone and is there again, with the folder it is in or by itself: it is told as an item,
     and whoever held its file, or held that there was none, is told that the file is another. */
  private thereAgain(node: Node): void {
    const back = this.project.left.delete(node.id);
    if ((back || this.project.known.has(node.id)) && !node.found.folder) {
      this.stale(node);
    }
  }
  private async lookAtFresh(): Promise<void> {
    for (const node of this.fresh) {
      this.thereAgain(node);
    }
    if (!this.project.scanned()) {
      return;
    }
    for (const node of this.fresh) {
      const under = await this.readUnder(node);
      for (const child of under) {
        if (this.project.left.has(child.id)) {
          this.thereAgain(child);
        }
        under.push(...(await this.readUnder(child)));
      }
    }
  }
  /* reads the level of an element and looks at its file, and answers what is directly under it */
  private async readUnder(node: Node): Promise<Node[]> {
    await this.project.heldOf(node);
    await this.project.checks.check(node);
    return [...(node.held?.children ?? [])];
  }

  /* ---- the items ------------------------------------------------------------------------------------------------ */

  private async makeItems(): Promise<void> {
    for (const node of this.candidates) {
      const before = node.made;
      /* an element nobody was sent is made when somebody asks for it */
      if (!this.there(node) || (before === undefined && !this.fresh.has(node))) {
        continue;
      }
      await this.project.make(node);
      if (node.made !== before) {
        this.differences.upserted.push(node);
      }
    }
  }
}
