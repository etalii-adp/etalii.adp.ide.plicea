/* Opens and closes the levels of the hierarchy, and changes its items. */
import type { Item } from '../../views';
import { Solution } from '../../gen/adp/storage/v1/solution_pb';
import { ignored, log } from '../../../log';
import { type Added, type Live, type Query, type Removed, type Search, depth, keyOf, within } from '../search';
import type { Done } from '../../views/documents';
import { newCallId } from '../../ids';
import { ReadSolution } from './solution-read';

/** Opens and closes the levels of the hierarchy, and changes its items. */
export abstract class ChangedSolution extends ReadSolution {
  /* a repository to offer when one is linked in, the name to show it by, and the level it usually goes into */
  get suggestedLink(): { repo: string; name: string; refs: readonly string[]; parent: Item | null } {
    const { repo, name, refs, parentId } = this.suggested;
    return { repo, name, refs, parent: this.seek(parentId) ?? null };
  }
  byId(id: string): Item | undefined {
    return this.live.get(id);
  }
  /* An item somebody names, such as a problem or a document: the item where it is here. Where it is not, it is asked
     for, and whoever listens for what arrives is told once it is here. A store asks while it takes in what it was
     told, and whoever waits for that finds the item; a part of the page that asks says so, and the page is told. */
  seek(id: string, drawn = false): Item | undefined {
    const item = this.live.get(id);
    if (item || !id || this.missing.has(id)) {
      return item;
    }
    if (drawn) {
      this.drawn.add(id);
    }
    if (this.sought.has(id)) {
      return undefined;
    }
    this.wanted.add(id);
    if (!this.asking) {
      this.asking = true;
      this.link.busy(Promise.resolve().then(() => this.fetch()));
    }
    return undefined;
  }
  /* the item at a place on disk, from the project's root folder */
  async revealPath(path: string): Promise<Item | undefined> {
    const revealed = await this.ask(Solution.method.reveal, { path });
    for (const level of revealed.levels) {
      this.level(level);
    }
    this.settle();
    return this.live.get(revealed.itemId);
  }
  /* every item that is here, in no order: the ones of the levels that were read */
  all(): IterableIterator<Item> {
    return this.live.values();
  }
  /* true while an item is part of the hierarchy */
  has(item: Item): boolean {
    return this.live.get(item.id) === item;
  }
  /* told after items arrived that were not here, so what is said of items can be said of them */
  onArrived(listener: () => void): () => void {
    return this.arrivals.add(listener);
  }
  /* told when what a part of the page asked for while it was drawn is here: an item it named, or what a search finds.
     Nothing changed, so it is not what somebody else did: the page draws what it now has, and takes nothing away */
  onAsked(listener: () => void): () => void {
    return this.asked.add(listener);
  }
  /* Reads what a window kept the ids of, all at once: the levels down to the items it names, and the children of the
     levels it had open, which the holder holds from then on. What is no longer there is left out. */
  async restore(named: readonly string[], opened: readonly string[], holder: object): Promise<void> {
    const ids = [...new Set(opened)].filter(id => id && !this.open.has(id));
    const levels = ids.map(id => this.ask(Solution.method.expand, { itemId: id }).catch(ignored('storage/solution')));
    await this.reveal([...named, ...ids]);
    const read = (await Promise.all(levels))
      .filter(children => !!children)
      .map(children => ({ children, level: this.live.get(children.itemId) }));
    /* a level after the ones above it, so its item is there */
    read.sort((a, b) => (a.level ? depth(a.level) : 0) - (b.level ? depth(b.level) : 0));
    for (const { children, level } of read) {
      if (!level?.children) {
        void this.ask(Solution.method.collapse, { itemId: children.itemId }).catch(ignored('storage/stores/solution'));
        continue;
      }
      let holders = this.holders.get(level.id);
      if (!holders) {
        this.holders.set(level.id, (holders = new Set()));
      }
      holders.add(holder);
      this.open.add(level.id);
      this.level(children);
    }
    this.settle();
  }
  /* lets go of every level somebody holds */
  release(holder: object): void {
    for (const level of this.heldBy(holder)) {
      this.collapse(level, holder);
    }
  }
  /* Holds a level open for somebody: its children are read, and what changes among them is told from then on. A level
     the backend tells of already is as it is now, and is not read again. True when its children were read for this,
     or were on their way. */
  async expand(level: Item, holder: object): Promise<boolean> {
    if (!level.children) {
      return false;
    }
    let holders = this.holders.get(level.id);
    if (!holders) {
      this.holders.set(level.id, (holders = new Set()));
    }
    holders.add(holder);
    if (this.open.has(level.id)) {
      const reading = this.reading.get(level.id);
      await reading;
      return !!reading;
    }
    await this.read(level);
    this.settle();
    return true;
  }
  /* Lets go of a level for somebody. When nobody holds it, nor a level below it, the backend is told, and of the
     highest level above it that is open for no other reason. */
  collapse(level: Item, holder: object): void {
    const holders = this.holders.get(level.id);
    if (!holders?.delete(holder)) {
      return;
    }
    if (!holders.size) {
      this.holders.delete(level.id);
    }
    this.close(level);
  }
  /* true while somebody holds the level open */
  held(level: Item, holder?: object): boolean {
    const holders = this.holders.get(level.id);
    return holder ? !!holders?.has(holder) : !!holders?.size;
  }
  /* the levels somebody holds open */
  heldBy(holder: object): Item[] {
    return [...this.holders]
      .filter(([, holders]) => holders.has(holder))
      .map(([id]) => this.live.get(id))
      .filter((level): level is Live => !!level);
  }
  /* The items of a query, in the order they were made. What is held of it is handed back at once. A query nobody
     asked before is asked now, and the page is told when its items are here. From then on it is asked again when the
     hierarchy changes, for as long as somebody reads it; one nobody read since is asked again when it is read. */
  found(query: Query, drawn = true): readonly Item[] {
    return this.asks(query, drawn).items.filter(item => this.has(item));
  }
  /* true once the items of a query are here as the hierarchy is now */
  settled(query: Query): boolean {
    const search = this.searches.get(keyOf(query));
    return !!search?.fresh && !search.flight;
  }
  /* the items of a query, once they are here */
  async find(query: Query): Promise<readonly Item[]> {
    await this.asks(query, false).flight;
    return this.found(query, false);
  }
  private asks(query: Query, drawn: boolean): Search {
    const key = keyOf(query);
    let search = this.searches.get(key);
    if (!search) {
      this.searches.set(key, (search = { query, items: [], fresh: false, used: true, asked: 0, flight: null }));
    }
    search.used = true;
    if (!search.fresh) {
      this.link.busy(this.search(search, drawn));
    }
    return search;
  }
  /* a new item of a kind as the last of a level; or, where a folder is named, one made of that plain folder of the
     level, which keeps its name and its files */
  async add(parent: Item, kind: string, folder = '', file = ''): Promise<Added> {
    const added = await this.call(Solution.method.add, { parentId: parent.id, kind, folder, file });
    /* a new one is named for the first time once; a folder or a file made an item keeps the name it has */
    if (!folder && !file) {
      this.unnamed.add(added.itemId);
    }
    return { item: await this.need(added.itemId), message: added.message };
  }
  /* Another name for an item, as its .adp keeps it: its file or folder keeps its name on disk (Peter, 2026-12-15),
     unless the item was made here and is named for the first time, wherever that is done, or first says it is. */
  async rename(item: Item, name: string, first = this.unnamed.has(item.id)): Promise<Done> {
    const done = await this.call(Solution.method.rename, { itemId: item.id, name, first });
    this.unnamed.delete(item.id);
    return done;
  }
  /* another name on disk for the file or folder of an item, or for a plain file or folder in its folder (path) */
  renameFile(item: Item, name: string, path = ''): Promise<Done> {
    return this.call(Solution.method.renameFile, { itemId: item.id, name, path });
  }
  /* a new empty file in the folder of an item, or in a plain folder in it */
  addFile(owner: Item, name: string, folder = ''): Promise<Done> {
    return this.call(Solution.method.addFile, { ownerId: owner.id, name, folder });
  }
  /* to another level, or to another place in its own: before one of the children there, or last. The item is here
     afterwards, also when the level it went to is not open. */
  async move(item: Item, to: Item, before?: Item): Promise<Done> {
    const done = await this.call(Solution.method.move, {
      itemId: item.id,
      parentId: to.id,
      beforeId: before?.id ?? '',
    });
    await this.reveal([item.id]);
    return done;
  }
  async remove(item: Item): Promise<Removed> {
    const id = newCallId();
    const done = await this.call(Solution.method.delete, { itemId: item.id }, id);
    return { message: done.message, undo: id };
  }
  /* an item the storage just named: it is here when its level is open, and is revealed when it is not */
  protected async need(id: string): Promise<Item> {
    if (!this.live.has(id)) {
      await this.reveal([id]);
    }
    return this.must(id);
  }
  private close(level: Item): void {
    let top: Item | null = null;
    for (let one: Item | null = level; one && one !== this.root; one = one.parent) {
      if (this.holders.has(one.id) || this.heldBelow(one)) {
        break;
      }
      if (this.open.has(one.id)) {
        top = one;
      }
    }
    if (!top) {
      return;
    }
    for (const id of [...this.open]) {
      const one = this.live.get(id);
      if (!one || within(one, top)) {
        this.open.delete(id);
      }
    }
    void this.ask(Solution.method.collapse, { itemId: top.id }).catch(ignored('storage/stores/solution'));
  }
  private heldBelow(level: Item): boolean {
    for (const id of this.holders.keys()) {
      const held = this.live.get(id);
      if (held && held !== level && within(held, level)) {
        return true;
      }
    }
    return false;
  }
  /* Asks for the items that were named in one go and are not here. What is named while they are on their way is
     asked for beside them, not after them. The ones the backend does not have are not asked for again until the
     hierarchy changes. */
  private async fetch(): Promise<void> {
    this.asking = false;
    const ids = [...this.wanted];
    this.wanted.clear();
    for (const id of ids) {
      this.sought.add(id);
    }
    let read = false;
    try {
      await this.reveal(ids);
      read = true;
    } catch (error) {
      /* asked again when somebody names them again */
      log.debug('storage/stores/solution', 'An error was let go', error);
    }
    let tell = false;
    for (const id of ids) {
      this.sought.delete(id);
      const here = this.live.has(id);
      if (read && !here) {
        this.missing.add(id);
      }
      if (this.drawn.delete(id) && here) {
        tell = true;
      }
    }
    if (tell) {
      this.asked.tell();
    }
  }
}
