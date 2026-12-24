/* The solution: the hierarchy of a project, read a level at a time. It holds one object per item it was sent, for as
   long as the item exists, and brings it up to date when the backend tells of a change.

   The root and its children are read when the project opens. The children of another item are read when somebody holds
   its level open (the Explorer for a row that is open, the document area for the level it shows), and from then on the
   backend tells what changes among them; when nobody holds a level any more the backend is told, and tells no more of
   it. An item another store or a document names is revealed: the levels down to it are read, and none of them is held
   open. The items of a kind, wherever they are, are found the same way. */
import { ignored, log } from '../../log';
import { fromBinary } from '@bufbuild/protobuf';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import {
  Solution,
  SolutionChangesSchema,
  type Children,
  type Flow,
  type Item as Kept,
} from '../gen/adp/storage/v1/solution_pb';
import { newCallId } from '../ids';
import type { Link, ProjectCall } from '../link';
import { Listeners } from '../listeners';
import type { Done, Item, Writable } from '../views';
import { present } from '../../platform/present';

type Live = Writable<Item>;
export interface Added extends Done {
  readonly item: Item;
}
/* what a delete answers: with its words, the name History takes it back by */
export interface Removed extends Done {
  readonly undo: string;
}
/* which items to find: of these kinds, or of every kind where none is named, and only the links where that is asked */
export interface Query {
  readonly kinds?: readonly string[];
  readonly links?: boolean;
}

/* what is held of a query: the items it found, whether it was asked since the hierarchy last changed, and whether
   somebody read it since it was last asked */
interface Search {
  query: Query;
  items: Item[];
  fresh: boolean;
  used: boolean;
  /* the reading of the hierarchy it was last asked in, and its answer while that is on its way */
  asked: number;
  flight: Promise<void> | null;
}

/* The items of the open project, from its root, and the calls that change them. */
export class SolutionStore {
  root!: Item;
  /* the folder the project is in */
  path = '';
  /* the items made here that were not named yet: the first name of one gives its file a name made from it */
  private readonly unnamed = new Set<string>();
  /* the project's root folder in its repository, where that is known */
  folder = '';
  revision = 0;
  private suggested = { repo: '', name: '', refs: [] as readonly string[], parentId: '' };
  private readonly live = new Map<string, Live>();
  /* an item that is gone keeps its object, so it is the same one when it comes back */
  private readonly gone = new Map<string, Live>();
  /* the arrows of a level as they were sent, for the ends that arrive later */
  private readonly flows = new Map<string, Flow[]>();
  /* who holds a level open, and the levels the backend tells of */
  private readonly holders = new Map<string, Set<object>>();
  private readonly open = new Set<string>();
  private readonly reading = new Map<string, Promise<void>>();
  /* true once an item arrived that was not here */
  private news = false;
  /* the items that left a level while a change was taken in */
  private left: string[] = [];
  /* the ids somebody named that are not here: the ones to ask for, and the ones the backend does not have either */
  private readonly wanted = new Set<string>();
  private readonly missing = new Set<string>();
  private asking = false;
  /* the ones that are on their way */
  private readonly sought = new Set<string>();
  /* the ones a part of the page named, which drew without the item and is told when it is here */
  private readonly drawn = new Set<string>();
  private readonly searches = new Map<string, Search>();
  /* how often the hierarchy was read as a whole, and the reading that is under way: what is asked beside it is taken
     in after it, so the root is there */
  private loads = 0;
  private loading: Promise<void> = Promise.resolve();
  private readonly arrivals = new Listeners();
  private readonly asked = new Listeners();

  private readonly call: ProjectCall;
  private readonly ask: ProjectCall;

  constructor(
    private readonly link: Link,
    projectId: string,
    private readonly resync: () => void,
  ) {
    this.call = link.of(projectId);
    this.ask = link.of(projectId, true);
    link.listen(
      'Solution',
      projectId,
      event => {
        this.apply(event);
      },
      () => this.load(),
    );
  }

  /* reads the root and its children, and again every level somebody holds open */
  load(): Promise<void> {
    this.loads++;
    const loading = this.readAll();
    this.loading = loading.catch(ignored('storage/stores/solution'));
    return loading;
  }
  private async readAll(): Promise<void> {
    const snapshot = await this.ask(Solution.method.read);
    this.take(snapshot.items);
    this.root = this.must(snapshot.rootId);
    this.listed(
      this.root as Live,
      snapshot.items.filter(item => item.id !== snapshot.rootId).map(item => item.id),
    );
    this.path = snapshot.path;
    this.folder = snapshot.root;
    this.suggested = {
      repo: snapshot.suggestedLink?.repository ?? '',
      name: snapshot.suggestedLinkName,
      refs: snapshot.suggestedLink?.refs ?? [],
      parentId: snapshot.suggestedLinkParentId,
    };
    this.revision = snapshot.revision;
    this.open.clear();
    this.open.add(this.root.id);
    this.stale();
    /* a level is read after the ones above it, so its item is there */
    const held = [...this.holders.keys()]
      .map(id => this.live.get(id))
      .filter((level): level is Live => !!level)
      .sort((a, b) => depth(a) - depth(b));
    for (const level of held) {
      await this.read(level).catch(ignored('storage/stores/solution'));
    }
    this.news = true;
    this.settle();
  }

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
  /* reads the levels down to items that are named, and gives the ones that are there */
  async reveal(ids: readonly string[]): Promise<Item[]> {
    const unknown = ids.filter(id => id && !this.live.has(id));
    if (unknown.length) {
      const revealed = await this.ask(Solution.method.reveal, { itemIds: unknown });
      for (const level of revealed.levels) {
        this.level(level);
      }
      this.settle();
    }
    return ids.map(id => this.live.get(id)).filter((item): item is Live => !!item);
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
    const levels = ids.map(id => this.ask(Solution.method.expand, { itemId: id }).catch(() => null));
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
    await this.read(level as Live);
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
  /* an empty name gives the item the icon of its kind again */
  setIcon(item: Item, icon: string): Promise<Done> {
    return this.call(Solution.method.setIcon, { itemId: item.id, icon });
  }
  /* an empty colour gives the icon of the item the colour of its kind again */
  setColour(item: Item, colour: string): Promise<Done> {
    return this.call(Solution.method.setColour, { itemId: item.id, colour });
  }
  /* a key the kind of a file item lets its entry carry, as the version of NVG; an empty value takes it out */
  setEntryKey(item: Item, key: string, value: string): Promise<Done> {
    return this.call(Solution.method.setEntryKey, { itemId: item.id, key, value });
  }
  /* the tools added to an item, each as the type of a tool without a version; none takes every tool away */
  setTools(item: Item, tools: readonly string[]): Promise<Done> {
    return this.call(Solution.method.setTools, { itemId: item.id, tools: [...tools] });
  }
  /* the kinds a level accepts, by their names: what a person may add to it */
  setAccepts(level: Item, accepts: readonly string[]): Promise<Done> {
    return this.call(Solution.method.setAccepts, { itemId: level.id, accepts: [...accepts] });
  }
  /* a link to the project in a folder of a repository, at a branch or a tag of it */
  async linkRepository(
    parent: Item,
    to: { repository: string; root: string; name: string; ref: string },
  ): Promise<Added> {
    const added = await this.call(Solution.method.link, { parentId: parent.id, ...to });
    return { item: await this.need(added.itemId), message: added.message };
  }
  setRef(item: Item, ref: string): Promise<Done> {
    return this.call(Solution.method.setRef, { itemId: item.id, ref });
  }
  updateLink(item: Item): Promise<Done> {
    return this.call(Solution.method.updateLink, { itemId: item.id });
  }

  private must(id: string): Item {
    const item = this.live.get(id);
    if (!item) {
      throw new Error(`The storage named an item it did not give: ${id}`);
    }
    return item;
  }
  /* an item the storage just named: it is here when its level is open, and is revealed when it is not */
  private async need(id: string): Promise<Item> {
    if (!this.live.has(id)) {
      await this.reveal([id]);
    }
    return this.must(id);
  }

  private read(level: Live): Promise<void> {
    const before = this.reading.get(level.id);
    if (before) {
      return before;
    }
    this.open.add(level.id);
    const read = this.ask(Solution.method.expand, { itemId: level.id })
      .then(
        children => {
          this.level(children);
        },
        (error: unknown) => {
          this.open.delete(level.id);
          throw error;
        },
      )
      .finally(() => this.reading.delete(level.id));
    this.reading.set(level.id, read);
    return read;
  }
  /* tells whoever listens for what arrives, when something did */
  private settle(): void {
    if (!this.news) {
      return;
    }
    this.news = false;
    this.arrivals.tell();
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
  private search(search: Search, drawn: boolean): Promise<void> {
    search.fresh = true;
    search.asked = this.loads;
    const flight = this.searched(search, drawn).finally(() => {
      if (search.flight === flight) {
        search.flight = null;
      }
    });
    return (search.flight = flight);
  }
  private async searched(search: Search, drawn: boolean): Promise<void> {
    try {
      const asked = this.ask(Solution.method.find, {
        kinds: [...(search.query.kinds ?? [])],
        links: !!search.query.links,
      });
      asked.catch(ignored('storage/stores/solution'));
      await this.loading;
      const found = await asked;
      for (const level of found.levels) {
        this.level(level);
      }
      const before = search.items;
      search.items = found.itemIds.map(id => this.live.get(id)).filter((item): item is Live => !!item);
      this.settle();
      if (drawn && (before.length !== search.items.length || before.some((item, i) => item !== search.items[i]))) {
        this.asked.tell();
      }
    } catch {
      search.fresh = false;
    }
  }
  /* After the hierarchy changed: what was not found may be there now, and what was found may be more. Whoever caused
     the change waits for it, and a page that did not is told of the change once all of it is read. */
  private stale(): void {
    this.missing.clear();
    for (const search of this.searches.values()) {
      /* asked beside this reading, and not answered yet: its answer is of the hierarchy as it is read now */
      if (search.flight && search.asked === this.loads) {
        continue;
      }
      search.fresh = false;
      if (!search.used) {
        continue;
      }
      search.used = false;
      this.link.busy(this.search(search, false));
    }
  }

  private apply(event: Event): void {
    if (event.revision <= this.revision) {
      return;
    }
    /* a change was missed: everything is read again */
    if (event.revision !== this.revision + 1) {
      this.revision = event.revision;
      this.resync();
      return;
    }
    const changes = fromBinary(SolutionChangesSchema, event.changes);
    this.left = [];
    this.take(changes.upserted);
    this.drop(changes.removed);
    this.revision = event.revision;
    this.stale();
    /* an item that left a level and is not gone went to a level that is not open here: it is asked for where it is
       now, so a tab that shows it keeps showing it */
    for (const id of this.left) {
      if (!changes.removed.includes(id)) {
        this.seek(id);
      }
    }
    this.settle();
  }

  /* the children of a level, as they were sent */
  private level(sent: Children): void {
    const level = this.live.get(sent.itemId);
    if (!level) {
      return;
    }
    this.take(sent.items);
    this.listed(
      level,
      sent.items.map(item => item.id),
    );
  }
  /* gives a level its children; one that is no longer among them, and was not sent as a child of another level, is
     gone from here */
  private listed(level: Live, ids: readonly string[]): void {
    const before = level.children ?? [];
    level.children = ids.map(id => this.live.get(id)).filter((child): child is Live => !!child);
    level.childCount = level.children.length;
    for (const child of before) {
      if (child.parent === level && !level.children.includes(child)) {
        this.drop([child.id]);
        this.left.push(child.id);
      }
    }
    this.arrows(level);
  }
  private arrows(level: Live): void {
    const flows = (this.flows.get(level.id) ?? [])
      .map(flow => [this.live.get(flow.fromId), this.live.get(flow.toId)] as const)
      .filter((pair): pair is readonly [Live, Live] => !!pair[0] && !!pair[1]);
    level.flows = flows.length ? flows : undefined;
  }

  private take(items: Kept[]): void {
    for (const item of items) {
      const known = this.live.get(item.id);
      const live: Live = known ?? this.gone.get(item.id) ?? { id: item.id, name: '', kind: '', parent: null };
      if (!known) {
        this.news = true;
      }
      this.gone.delete(item.id);
      this.live.set(item.id, live);
      live.name = item.name;
      live.kind = item.kind;
      live.icon = item.icon || undefined;
      live.colour = item.colour || undefined;
      live.entryKeys = Object.keys(item.entryKeys).length ? { ...item.entryKeys } : undefined;
      live.tools = item.tools.length ? [...item.tools] : undefined;
      live.fresh = item.fresh || undefined;
      live.accepts = item.accepts.length ? item.accepts : undefined;
      live.link = item.link
        ? {
            repo: item.link.repository,
            ref: item.link.ref,
            refs: item.link.refs,
            resolved: item.link.resolved,
            root: item.link.root || undefined,
            editable: item.link.editable || undefined,
            called: item.link.called || undefined,
          }
        : undefined;
      live.file = item.file || undefined;
      live.files = item.files.length ? item.files : undefined;
      live.ignoredFiles = item.ignoredFiles.length ? item.ignoredFiles : undefined;
      live.childCount = item.container ? item.childCount : undefined;
      if (!item.container) {
        live.children = undefined;
      } else if (!live.children) {
        live.children = [];
      }
      this.flows.set(item.id, item.flows);
    }
    /* once every item is there, the ones that name others can point at them */
    for (const sent of items) {
      const live = present(this.live.get(sent.id), 'this.live.get(sent.id)');
      const parent = this.live.get(sent.parentId) ?? null;
      /* an item that went to another level leaves the one it was in */
      if (live.parent && live.parent !== parent && live.parent.children?.includes(live)) {
        (live.parent as Live).children = live.parent.children.filter(child => child !== live);
      }
      live.parent = parent;
    }
    for (const sent of items) {
      const live = present(this.live.get(sent.id), 'this.live.get(sent.id)');
      /* the ids of its children are sent with a level that is held open, and an empty level has none to send */
      if (sent.container && (sent.children.length || !sent.childCount)) {
        this.listed(live, sent.children);
      } else if (sent.container) {
        this.arrows(live);
      }
    }
  }
  /* takes items away, with everything that is under them here */
  private drop(ids: readonly string[]): void {
    for (const id of ids) {
      const item = this.live.get(id);
      if (!item) {
        continue;
      }
      this.live.delete(id);
      this.gone.set(id, item);
      this.open.delete(id);
      if (item.parent?.children?.includes(item) && this.live.get(item.parent.id) === item.parent) {
        (item.parent as Live).children = item.parent.children.filter(child => child !== item);
      }
      this.drop((item.children ?? []).filter(child => child.parent === item).map(child => child.id));
    }
  }
}

const depth = (item: Item): number => (item.parent ? depth(item.parent) + 1 : 0);
const keyOf = (query: Query): string => JSON.stringify([query.kinds ?? [], !!query.links]);
/* true for a level and for everything under it */
const within = (item: Item, level: Item): boolean => {
  for (let one: Item | null = item; one; one = one.parent) {
    if (one === level) {
      return true;
    }
  }
  return false;
};
