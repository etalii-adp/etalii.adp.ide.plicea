/* The solution: the hierarchy of a project. It holds one object per item for as long as the item exists, and brings it
   up to date when the backend tells of a change. */
import { fromBinary } from '@bufbuild/protobuf';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import { Solution, SolutionChangesSchema, type Item as Kept } from '../gen/adp/storage/v1/solution_pb';
import { newCallId } from '../ids';
import type { Link, ProjectCall } from '../link';
import type { Done, Item, Writable } from '../views';

type Live = Writable<Item>;
export interface Added extends Done {
  readonly item: Item;
}
/* what a delete answers: with its words, the name History takes it back by */
export interface Removed extends Done {
  readonly undo: string;
}

export class SolutionStore {
  root!: Item;
  /* the folder the project is in */
  path = '';
  /* the project's root folder in its repository, where that is known */
  folder = '';
  /* a repository to offer when one is linked in, the name to show it by, and the level it usually goes into */
  suggestedLink: { repo: string; name: string; refs: readonly string[]; parent: Item | null } = {
    repo: '',
    name: '',
    refs: [],
    parent: null,
  };
  revision = 0;
  private readonly live = new Map<string, Live>();
  /* an item that is gone keeps its object, so it is the same one when it comes back */
  private readonly gone = new Map<string, Live>();

  private readonly call: ProjectCall;

  constructor(
    link: Link,
    projectId: string,
    private readonly resync: () => void,
  ) {
    this.call = link.of(projectId);
    link.listen(
      'Solution',
      projectId,
      event => this.apply(event),
      () => this.load(),
    );
  }

  async load(): Promise<void> {
    const snapshot = await this.call(Solution.method.read);
    this.take(snapshot.items);
    this.drop([...this.live.keys()].filter(id => !snapshot.items.some(item => item.id === id)));
    this.root = this.must(snapshot.rootId);
    this.path = snapshot.path;
    this.folder = snapshot.root;
    this.suggestedLink = {
      repo: snapshot.suggestedLink?.repository ?? '',
      name: snapshot.suggestedLinkName,
      refs: snapshot.suggestedLink?.refs ?? [],
      parent: this.byId(snapshot.suggestedLinkParentId) ?? null,
    };
    this.revision = snapshot.revision;
  }

  byId(id: string): Item | undefined {
    return this.live.get(id);
  }
  /* every item there is, in no order */
  all(): IterableIterator<Item> {
    return this.live.values();
  }
  /* true while an item is part of the hierarchy */
  has(item: Item): boolean {
    return this.live.get(item.id) === item;
  }

  async add(parent: Item, kind: string): Promise<Added> {
    const added = await this.call(Solution.method.add, { parentId: parent.id, kind });
    return { item: this.must(added.itemId), message: added.message };
  }
  rename(item: Item, name: string): Promise<Done> {
    return this.call(Solution.method.rename, { itemId: item.id, name });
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
  async linkRepository(parent: Item, repository: string, name: string, ref: string): Promise<Added> {
    const added = await this.call(Solution.method.link, {
      parentId: parent.id,
      repository,
      name,
      ref,
    });
    return { item: this.must(added.itemId), message: added.message };
  }
  setRef(item: Item, ref: string): Promise<Done> {
    return this.call(Solution.method.setRef, { itemId: item.id, ref });
  }
  updateLink(item: Item): Promise<Done> {
    return this.call(Solution.method.updateLink, { itemId: item.id });
  }

  private must(id: string): Item {
    const item = this.live.get(id);
    if (!item) throw new Error(`The storage named an item it did not give: ${id}`);
    return item;
  }

  private apply(event: Event): void {
    if (event.revision <= this.revision) return;
    /* a change was missed: everything is read again */
    if (event.revision !== this.revision + 1) {
      this.revision = event.revision;
      this.resync();
      return;
    }
    const changes = fromBinary(SolutionChangesSchema, event.changes);
    this.take(changes.upserted);
    this.drop(changes.removed);
    this.revision = event.revision;
  }

  private take(items: Kept[]): void {
    for (const item of items) {
      const live: Live = this.live.get(item.id) ??
        this.gone.get(item.id) ?? { id: item.id, name: '', kind: '', parent: null };
      this.gone.delete(item.id);
      this.live.set(item.id, live);
      live.name = item.name;
      live.kind = item.kind;
      live.icon = item.icon || undefined;
      live.fresh = item.fresh || undefined;
      live.accepts = item.accepts.length ? item.accepts : undefined;
      live.link = item.link
        ? {
            repo: item.link.repository,
            ref: item.link.ref,
            refs: item.link.refs,
            resolved: item.link.resolved,
            root: item.link.root || undefined,
          }
        : undefined;
      live.file = item.file || undefined;
      live.files = item.files.length ? item.files : undefined;
      live.ignoredFiles = item.ignoredFiles.length ? item.ignoredFiles : undefined;
    }
    /* once every item is there, the ones that name others can point at them */
    const known = (id: string): Item | undefined => this.live.get(id);
    for (const sent of items) {
      const live = this.live.get(sent.id)!;
      live.parent = known(sent.parentId) ?? null;
      live.children = sent.container ? sent.children.map(known).filter((child): child is Item => !!child) : undefined;
      const flows = sent.flows
        .map(flow => [known(flow.fromId), known(flow.toId)] as const)
        .filter((pair): pair is readonly [Item, Item] => !!pair[0] && !!pair[1]);
      live.flows = flows.length ? flows : undefined;
    }
  }
  private drop(ids: string[]): void {
    for (const id of ids) {
      const item = this.live.get(id);
      if (item) {
        this.live.delete(id);
        this.gone.set(id, item);
      }
    }
  }
}
