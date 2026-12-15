/* Which documents of a project hold each id, and the messages that keep the items that share an id the same: what Link
   and Edit › Link › Find Potential Duplicates are made of. Every diagram says which items its documents hold and how
   it follows an update of one (src/tools/_service/items.ts, ItemsForm); an id may be held by several documents, and an
   item whose id is held by two or more is linked.

   - The index is the project's own: what the documents of one project hold, read from their files whenever a file is
     another than when it was read, and kept in the data folder of the program (data/items/<project>.json), never in
     the project or its repository. A cache that is not there, or cannot be read, is made again from the documents.
   - When a document is written and an item that is linked took another name in it, every other document that holds
     its id is told (an ItemEvent), and the tool of each updates its own document: the writes are part of the same
     command, so one Undo takes all of them back. The same messages carry a link: the items that are linked take one
     id and one name.

   Nothing here writes a file of the project or reads a disk: the program hands it its documents and its data folder
   (StoreLinks, src/tools/_service/store-host.ts), it answers what the files are to become, and the program writes
   them as one command. */
import { Refused } from '../../../../core/storage/backend';
import { newLinkId, type ItemsForm, type ItemUpdate, type LinkableItem } from '../../../_service/items';
import type { OpenedProject, StoreDocumentChange, StoreLinks, StoreNode } from '../../../_service/store-host';

type Node = StoreNode;

/* what was read of the items of one document: its path, the size and moment of its file then, and its items */
interface Indexed {
  path: string;
  seen: string;
  items: readonly LinkableItem[];
}
/* the cache as it is kept */
interface Kept {
  version: number;
  documents: Record<string, Indexed>;
}
const KEPT_VERSION = 1;

/** A message to the documents that hold an id: the item took another id, another name, or both. */
export interface ItemEvent {
  readonly id: string;
  readonly newId?: string;
  readonly name?: string;
}

/** A document as it is to be written: its item, its path, the version it was read as, and its text afterwards. */
export interface DocumentChange extends StoreDocumentChange {
  readonly node: Node;
}

/** An item of a document, by the item whose document it is and its key there. */
export interface ItemRef {
  readonly itemId: string;
  readonly key: string;
}

/* a document as it is read now: its text, the version it was read as, and what its tool makes of it */
interface Opened {
  node: Node;
  path: string;
  form: ItemsForm<unknown>;
  version: string;
  document: unknown;
}

export class ItemIndex {
  private readonly documents = new Map<string, Indexed>();
  private readonly loaded: Promise<void>;
  private keeping: Promise<void> = Promise.resolve();
  /* the refresh that is under way, which a second one waits for */
  private refreshing: Promise<void> | undefined;

  constructor(
    private readonly host: StoreLinks,
    private readonly project: OpenedProject,
    /* where the cache is kept in the program's data folder, outside the project; none keeps it nowhere */
    private readonly file?: string,
  ) {
    this.loaded = this.load();
  }

  /* the cache as it was kept, where it can be read: a document that is no longer as it was then is read again */
  private async load(): Promise<void> {
    if (!this.file) return;
    try {
      const text = await this.host.kept(this.file);
      if (text === null) return;
      const kept = JSON.parse(text) as Kept;
      if (kept.version !== KEPT_VERSION || typeof kept.documents !== 'object') return;
      for (const [id, one] of Object.entries(kept.documents))
        if (typeof one?.path === 'string' && Array.isArray(one.items)) this.documents.set(id, one);
    } catch {
      /* no cache, or one that cannot be read: it is made again from the documents */
    }
  }
  private keep(): void {
    const file = this.file;
    if (!file) return;
    const kept: Kept = { version: KEPT_VERSION, documents: Object.fromEntries(this.documents) };
    this.keeping = this.keeping.then(() => this.host.keep(file, JSON.stringify(kept))).catch(() => undefined);
  }

  /* the form of the items of an element's document, where its tool has one and the document is a file of the project
     that can be written */
  private formOf(node: Node): ItemsForm<unknown> | undefined {
    return this.host.formOf(this.project, node);
  }
  /* every element whose document holds items that can be linked */
  holders(): Node[] {
    return this.host.holders(this.project);
  }

  /* Reads again what each document holds where its file is another than when it was read, and forgets the documents
     that are gone. */
  fresh(): Promise<void> {
    return (this.refreshing ??= this.refresh().finally(() => (this.refreshing = undefined)));
  }
  private async refresh(): Promise<void> {
    await this.loaded;
    await this.project.disk.levelsRead();
    let changed = false;
    const there = new Set<string>();
    for (const node of this.holders()) {
      there.add(node.id);
      const form = this.formOf(node)!;
      const was = this.documents.get(node.id);
      const seen = await this.host.seen(this.project, node);
      if (seen === undefined) continue;
      if (was && was.path === node.path && was.seen === seen) continue;
      this.documents.set(node.id, { path: node.path, seen, items: await this.itemsIn(node, form) });
      changed = true;
    }
    for (const id of [...this.documents.keys()])
      if (!there.has(id)) {
        this.documents.delete(id);
        changed = true;
      }
    if (changed) this.keep();
  }
  /* the items of a document as its file holds them now; none where it cannot be read */
  private async itemsIn(node: Node, form: ItemsForm<unknown>): Promise<readonly LinkableItem[]> {
    try {
      const read = await this.host.read(this.project, node);
      if ('notText' in read || !read.text.trim()) return [];
      return form.items(form.read(read.text));
    } catch {
      return [];
    }
  }

  /** How many documents hold an id. */
  uses(id: string): number {
    let count = 0;
    for (const one of this.documents.values()) if (one.items.some(item => item.id === id)) count++;
    return count;
  }
  /* the elements whose document holds an id */
  private holdersOf(id: string): Node[] {
    return [...this.documents.entries()]
      .filter(([, one]) => one.items.some(item => item.id === id))
      .flatMap(([nodeId]) => this.project.disk.node(nodeId) ?? []);
  }

  /** Every document whose items can be linked, with its items and how many documents hold the id of each. */
  async linkables(): Promise<{ node: Node; items: (LinkableItem & { uses: number })[] }[]> {
    await this.fresh();
    return this.holders().flatMap(node => {
      const one = this.documents.get(node.id);
      return one ? [{ node, items: one.items.map(item => ({ ...item, uses: item.id ? this.uses(item.id) : 1 })) }] : [];
    });
  }

  /* a document as it is on disk now, read by its tool */
  private async opened(node: Node): Promise<Opened> {
    const form = this.formOf(node);
    if (!form) throw new Refused('invalid', `The items of ${node.found.name} cannot be linked.`);
    const read = await this.host.read(this.project, node);
    if ('notText' in read) throw new Refused('invalid', `${node.path} cannot be read. ${read.notText}`);
    let document: unknown;
    try {
      document = form.read(read.text);
    } catch (error) {
      throw new Refused(
        'invalid',
        `${node.path} cannot be read by its tool. ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return { node, path: this.host.documentOf(this.project, node) ?? node.path, form, version: read.version, document };
  }

  /* The documents that follow messages: each that holds the id of one updates its own document (ItemsForm.update),
     and what it holds then is checked, so that no document holds an id twice. */
  private follow(
    documents: Map<string, Opened>,
    messages: ReadonlyMap<string, readonly ItemUpdate[]>,
  ): DocumentChange[] {
    const changes: DocumentChange[] = [];
    for (const [nodeId, updates] of messages) {
      const one = documents.get(nodeId)!;
      let document = one.document;
      for (const update of updates) {
        const updated = one.form.update(document, update);
        if (updated === undefined)
          throw new Refused('changed', `${one.node.found.name} no longer holds the item it held. Nothing was changed.`);
        document = updated;
      }
      const ids = one.form.items(document).flatMap(item => (item.id ? [item.id] : []));
      const twice = ids.find((id, at) => ids.indexOf(id) !== at);
      if (twice)
        throw new Refused(
          'invalid',
          `${one.node.found.name} would hold two items that share the id ${twice}: two items of one document cannot be linked. Nothing was changed.`,
        );
      const written = one.form.write(document);
      changes.push({ node: one.node, path: one.path, version: one.version, text: written });
    }
    return changes;
  }

  /* The messages an event is told as: one to every document that holds its id, but those named, which have their own. */
  private async tell(
    event: ItemEvent,
    documents: Map<string, Opened>,
    messages: Map<string, ItemUpdate[]>,
    except: ReadonlySet<string> = new Set(),
  ): Promise<void> {
    for (const node of this.holdersOf(event.id)) {
      if (except.has(node.id)) continue;
      if (!documents.has(node.id)) documents.set(node.id, await this.opened(node));
      const update: ItemUpdate = {
        key: event.id,
        ...(event.newId && event.newId !== event.id ? { newId: event.newId } : {}),
        ...(event.name !== undefined ? { name: event.name } : {}),
      };
      messages.set(node.id, [...(messages.get(node.id) ?? []), update]);
    }
  }

  /** What follows a write of a document's text, which has not been written yet: where a linked item took another name
      in it, every other document that holds its id is told, and what each of them is to become is answered. A
      document whose tool lets no item be linked, or that cannot be read, has nothing follow it. */
  async following(node: Node, written: string): Promise<DocumentChange[]> {
    const form = this.formOf(node);
    if (!form) return [];
    await this.loaded;
    let before: readonly LinkableItem[];
    let after: readonly LinkableItem[];
    try {
      before = (await this.opened(node).then(one => form.items(one.document))) ?? [];
      after = form.items(form.read(written));
    } catch {
      return [];
    }
    const renamed = after.filter(item => item.id && before.some(was => was.id === item.id && was.name !== item.name));
    if (!renamed.length) return [];
    await this.fresh();
    const documents = new Map<string, Opened>();
    const messages = new Map<string, ItemUpdate[]>();
    for (const item of renamed)
      if (this.uses(item.id!) > 1)
        await this.tell({ id: item.id!, name: item.name }, documents, messages, new Set([node.id]));
    return messages.size ? this.follow(documents, messages) : [];
  }

  /** What linking items makes of the documents: every one takes one id, that of an item that is linked already, or
      else the target's (a new one where the target has none yet), and one name; every other document that holds an id
      that goes, or the id that stays, is told. Two items of one document are refused. */
  async link(
    refs: readonly ItemRef[],
    name: string,
    target: number,
  ): Promise<{ id: string; changes: DocumentChange[] }> {
    if (refs.length < 2) throw new Refused('invalid', 'Linking takes two items or more.');
    if (!(target >= 0 && target < refs.length)) throw new Refused('invalid', 'The target is one of the items.');
    const named = name.trim();
    if (!named) throw new Refused('invalid', 'The linked item has a name.');
    await this.fresh();
    const documents = new Map<string, Opened>();
    const items: { ref: ItemRef; item: LinkableItem; node: Node }[] = [];
    for (const ref of refs) {
      const node = this.project.disk.node(ref.itemId);
      if (!node) throw new Refused('gone', 'A document of the items is no longer there.');
      if (documents.has(node.id))
        throw new Refused('invalid', `Two items of ${node.found.name} cannot be linked: they are in one document.`);
      const one = await this.opened(node);
      documents.set(node.id, one);
      const item = one.form.items(one.document).find(it => it.key === ref.key);
      if (!item) throw new Refused('gone', `${node.found.name} no longer holds that item.`);
      items.push({ ref, item, node });
    }
    const linked = [...new Set(items.flatMap(one => (one.item.id && this.uses(one.item.id) > 1 ? [one.item.id] : [])))];
    const targetId = items[target].item.id;
    const id = targetId && linked.includes(targetId) ? targetId : (linked[0] ?? targetId ?? newLinkId());
    for (const { node } of items) {
      const form = documents.get(node.id)!.form;
      if (!form.accepts(id))
        throw new Refused(
          'invalid',
          `${node.found.name} cannot keep the id ${id}, which its file does not allow. Pick its item as the target instead.`,
        );
    }
    const messages = new Map<string, ItemUpdate[]>();
    const own = new Set(items.map(one => one.node.id));
    for (const { item, node } of items)
      messages.set(node.id, [{ key: item.key, ...(item.id !== id ? { newId: id } : {}), name: named }]);
    /* the groups that go into this one, and the one that stays, each item of them with the name */
    for (const gone of linked.filter(one => one !== id))
      await this.tell({ id: gone, newId: id, name: named }, documents, messages, own);
    await this.tell({ id, name: named }, documents, messages, own);
    for (const nodeId of messages.keys()) {
      const one = documents.get(nodeId)!;
      if (!one.form.accepts(id))
        throw new Refused('invalid', `${one.node.found.name} cannot keep the id ${id}, which its file does not allow.`);
    }
    return { id, changes: this.follow(documents, messages) };
  }

  /** What unlinking items makes of the documents: the items named, all holding one id that other documents hold too,
      take one new id together, which each of their files allows, and the documents that are not named keep the id.
      Names stay as they are. Refused where the items are of one document, hold different ids, or are all that hold
      the id. */
  async unlink(refs: readonly ItemRef[]): Promise<{ id: string; changes: DocumentChange[] }> {
    if (!refs.length) throw new Refused('invalid', 'Unlinking takes one item or more.');
    await this.fresh();
    const documents = new Map<string, Opened>();
    const items: { item: LinkableItem; node: Node }[] = [];
    for (const ref of refs) {
      const node = this.project.disk.node(ref.itemId);
      if (!node) throw new Refused('gone', 'A document of the items is no longer there.');
      if (documents.has(node.id))
        throw new Refused('invalid', `Two items of ${node.found.name} cannot be unlinked: they are in one document.`);
      const one = await this.opened(node);
      documents.set(node.id, one);
      const item = one.form.items(one.document).find(it => it.key === ref.key);
      if (!item) throw new Refused('gone', `${node.found.name} no longer holds that item.`);
      items.push({ item, node });
    }
    const was = items[0].item.id;
    if (!was || this.uses(was) < 2) throw new Refused('invalid', `"${items[0].item.name}" is not linked.`);
    if (items.some(one => one.item.id !== was))
      throw new Refused('invalid', 'The items are not linked with each other: they hold different ids.');
    if (items.length >= this.uses(was))
      throw new Refused('invalid', 'Every document that holds the item would leave it: leave at least one linked.');
    const fits = (id: string): boolean => items.every(({ node }) => documents.get(node.id)!.form.accepts(id));
    let id = newLinkId();
    for (let tries = 0; !fits(id) || this.uses(id) > 0; tries++) {
      if (tries > 20) throw new Refused('invalid', 'No new id fits the files of the items. Nothing was changed.');
      id = newLinkId();
    }
    const messages = new Map<string, ItemUpdate[]>(
      items.map(({ item, node }) => [node.id, [{ key: item.key, newId: id }]]),
    );
    return { id, changes: this.follow(documents, messages) };
  }
}

/** Where the index of a project is kept: in the data folder of the program, outside every repository. */
export const itemsCacheOf = (projectId: string): string => `items/${projectId}.json`;
