/* Holds the hierarchy as far as it was read, and searches it. */
import type { KindName } from '../../../platform/shapes';
import type { Item } from '../../views';
import { type Live, type Search, depth } from '../search';
import { type Children, type Flow, type Item as Kept, Solution } from '../../gen/adp/storage/v1/solution_pb';
import { Listeners } from '../../listeners';
import type { Link, ProjectCall } from '../../link';
import { ignored } from '../../../log';
import { present } from '../../../platform/present';
import type { Event } from '../../gen/adp/storage/v1/envelope_pb';

/** Holds the hierarchy as far as it was read, and searches it. */
export abstract class ReadSolution {
  protected abstract apply(event: Event): void;
  root!: Item;
  /* the folder the project is in */
  path = '';
  /* the items made here that were not named yet: the first name of one gives its file a name made from it */
  protected readonly unnamed = new Set<string>();
  /* the project's root folder in its repository, where that is known */
  folder = '';
  revision = 0;
  protected suggested = { repo: '', name: '', refs: [] as readonly string[], parentId: '' };
  protected readonly live = new Map<string, Live>();
  /* an item that is gone keeps its object, so it is the same one when it comes back */
  private readonly gone = new Map<string, Live>();
  /* the arrows of a level as they were sent, for the ends that arrive later */
  private readonly flows = new Map<string, Flow[]>();
  /* who holds a level open, and the levels the backend tells of */
  protected readonly holders = new Map<string, Set<object>>();
  protected readonly open = new Set<string>();
  protected readonly reading = new Map<string, Promise<void>>();
  /* true once an item arrived that was not here */
  private news = false;
  /* the items that left a level while a change was taken in */
  protected left: string[] = [];
  /* the ids somebody named that are not here: the ones to ask for, and the ones the backend does not have either */
  protected readonly wanted = new Set<string>();
  protected readonly missing = new Set<string>();
  protected asking = false;
  /* the ones that are on their way */
  protected readonly sought = new Set<string>();
  /* the ones a part of the page named, which drew without the item and is told when it is here */
  protected readonly drawn = new Set<string>();
  protected readonly searches = new Map<string, Search>();
  /* how often the hierarchy was read as a whole, and the reading that is under way: what is asked beside it is taken
     in after it, so the root is there */
  private loads = 0;
  private loading: Promise<void> = Promise.resolve();
  protected readonly arrivals = new Listeners();
  protected readonly asked = new Listeners();
  protected readonly call: ProjectCall;
  protected readonly ask: ProjectCall;
  protected readonly link: Link;
  protected readonly resync: () => void;
  constructor(link: Link, projectId: string, resync: () => void) {
    this.link = link;
    this.resync = resync;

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
      this.root,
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
  protected must(id: string): Item {
    const item = this.live.get(id);
    if (!item) {
      throw new Error(`The storage named an item it did not give: ${id}`);
    }
    return item;
  }
  protected read(level: Live): Promise<void> {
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
  protected settle(): void {
    if (!this.news) {
      return;
    }
    this.news = false;
    this.arrivals.tell();
  }
  protected search(search: Search, drawn: boolean): Promise<void> {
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
  protected stale(): void {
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
  /* the children of a level, as they were sent */
  protected level(sent: Children): void {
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
  protected take(items: Kept[]): void {
    for (const item of items) {
      const known = this.live.get(item.id);
      const live: Live = known ??
        this.gone.get(item.id) ?? { id: item.id, name: '', kind: item.kind as KindName, parent: null };
      if (!known) {
        this.news = true;
      }
      this.gone.delete(item.id);
      this.live.set(item.id, live);
      live.name = item.name;
      live.kind = item.kind as KindName;
      live.icon = item.icon || undefined;
      live.colour = item.colour || undefined;
      live.entryKeys = Object.keys(item.entryKeys).length ? { ...item.entryKeys } : undefined;
      live.tools = item.tools.length ? [...item.tools] : undefined;
      live.fresh = item.fresh || undefined;
      live.accepts = item.accepts.length ? (item.accepts as KindName[]) : undefined;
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
      } else {
        live.children ??= [];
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
  protected drop(ids: readonly string[]): void {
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
