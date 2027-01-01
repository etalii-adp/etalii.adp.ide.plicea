/* Reads the files of a project on disk, and checks them. */
import { type Held, LINK, type Node, toolsAdded } from '../nodes';
import { nth, present } from '../../../platform/present';
import { type Carried, type DiskError, conflictError, duplicateIds, join } from '../../../disk/errors';
import { readLevel } from '../../../disk/level-reading';
import { takenBy } from '../../../disk/project';
import { isPlainFile } from '../../../disk/level';
import { LOOKED_AT_ONCE, MOST_FOUND, OWN, SIDE_BY_SIDE, UNSEARCHED } from './looked';
import { textOrder } from '../../../platform/texts/order';
import { readBytes, readText, realpath, stat } from '../../../files';
import * as text from '../files/text';
import { sep } from 'node:path';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules/names-and-paths';
import { toolOf as typeOf } from '../../../platform/kind';
import { folderOf } from '../../making/project';
import { ignored } from '../../../log';
import { quiet } from '../../calls/activity';
import { ATTRIBUTES_FILE, IGNORE_FILE, rootWarnings } from '../../../disk/root-files';
import type { Warning } from './findings';
import { ProjectListing } from './project-listing';

/** Reads the files of a project on disk, and checks them. */
export abstract class ProjectReading extends ProjectListing {
  /* the level of a folder element, read from disk; was is the level as it was read before, whose elements stay the
     ones they were where they are still there */
  protected async read(node: Node, was?: Held): Promise<Held> {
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
  /* the size and the moment of the files a level has beside its elements, and of its own settings */
  protected async beside(node: Node): Promise<string> {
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
  protected leveled(node: Node): boolean {
    if (!node.found.folder || !node.found.own) {
      return false;
    }
    return !this.isLink(node) || !!node.linked?.settings;
  }
  protected async heldOf(node: Node): Promise<Held | undefined> {
    if (this.isLink(node) && !node.linked) {
      await this.follow(node);
    }
    if (!this.leveled(node)) {
      return undefined;
    }
    return (node.held ??= await this.read(node));
  }
  /* true for an element kept as the files of its folder (a web page) */
  protected paged(node: Node): boolean {
    const kind = this.kind(node);
    return !!kind && !!folderOf(kind);
  }
  /* Reads an element and everything under it. The files of a level are looked at side by side, a few at a time: each
     is a question or two to the system, and a folder of ten thousand of them is read in the time the system takes to
     answer, not in the time it takes to ask one after the other (SC-013). */
  protected async deepFiles(node: Node): Promise<void> {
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
      await this.checks.room();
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
  /* true for a project with so many files that looking at all of them takes longer than anybody waits for a page */
  large(): boolean {
    return this.byId.size > LOOKED_AT_ONCE;
  }
  /* reads what git is told of the project's files in its root folder, and says what that lacks */
  protected async lacks(): Promise<void> {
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
  protected lacked(): void {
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
  protected wrong(): string {
    return JSON.stringify([this.errors(), this.warnings()]);
  }
  /* every element, the root first and a level after the element that holds it; whole() has to be over */
  all(): Node[] {
    const under = (node: Node): Node[] => [node, ...(node.held?.children ?? []).flatMap(under)];
    return under(this.root);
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
}
