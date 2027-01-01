/* Lists the folders and documents of a project on disk, and follows its roots. */
import type { Node } from '../nodes';
import {
  type DiskError,
  conflictError,
  hasConflictMarkers,
  join,
  settingsPath,
  userSettingsPath,
} from '../../../disk/errors';
import { NotFollowed } from '../files/links';
import type { Settings, UserSettings } from '../../../platform/adp-file';
import type { Found, Listed } from '../../../disk/level';
import { readFilled } from '../filled';
import type { Read } from '../../../disk/pairs-of';
import { Refused } from '../../../storage/backend';
import { readSettings, readUserSettings } from '../../../disk/write-settings';
import { settingsFindings } from '../checks/settings-checks';
import { type DocumentRead, readDocument } from '../../../loader/documents';
import * as text from '../files/text';
import { USER_SETTINGS_FILE, isAdpDocument, isRegistration, keptNames } from '../../../storage/rules/names-and-paths';
import type { Entry } from '../files/paths';
import { textOrder } from '../../../platform/texts/order';
import { keptEndings } from './looked';
import { textOf } from '../files/where';
import { shortGuidOf } from '../../../storage/ids';
import { type Stats, stat } from '../../../files';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { toolOf as typeOf } from '../../../platform/kind';
import { ProjectRoots } from './project-roots';

/** Lists the folders and documents of a project on disk, and follows its roots. */
export abstract class ProjectListing extends ProjectRoots {
  /* Follows a link: where it leads, and the .adp of that folder, which is the element the link shows as. One that
     cannot be followed is an error of its own file, with nothing under it (FR-026). */
  protected async follow(node: Node): Promise<void> {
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
  protected rootOf(settings: Settings): Node {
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
    if (settings.color) {
      found.color = settings.color;
    }
    return { id: settings.id, path: '', found };
  }
  /* the bytes of a file of the project, read once it is filled or has been still (filled.ts) */
  readFilled(file: string): Promise<Uint8Array> {
    return readFilled(file, this.settles, undefined, this.heldAt);
  }
  /* the .adp of a folder as it reads; nothing where the folder has none */
  protected async settingsAt(folder: string): Promise<Read<Settings> | undefined> {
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
  /* What the folder of an element holds, each folder and each document with what its own .adp reads as. The files of a
     folder that is no element are put in loose, and what is wrong with a document in errors. */
  protected async listing(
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
    /* the errors of the level are its own from here on, so what is found later is among them too */
    this.checks.checkDocument(path, document, wrong => errors.push(wrong));
    return { name, folder: false, document };
  }
  /* what a person set for themselves on a level; what is wrong with it is put in errors */
  protected async userSettings(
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
  protected async childOf(node: Node, found: Found, before: ReadonlyMap<string, Node>, out: boolean): Promise<Node> {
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
  protected async about(path: string): Promise<Stats | null> {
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
  protected async listed(path: string): Promise<Entry[]> {
    try {
      return await this.roots.list(await this.holding(path));
    } catch {
      return [];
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
  /* the kind of an element, where a tool here knows it; a link that was followed is of the kind of what it leads to */
  kind(node: Node): Kind | undefined {
    return this.byType.get(typeOf(node.linked?.settings?.kind ?? node.found.kind));
  }
  protected forget(node: Node): void {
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
}
