/* Which documents of a project hold each id, and the messages that keep the items that share an id the same: what Link
   and Edit › Link › Find Potential Duplicates are made of. Every diagram says which items its documents hold and how
   it follows an update of one (src/core/platform/service/items.ts, ItemsForm); an id may be held by several documents, and an
   item whose id is held by two or more is linked.

   - The index is the project's own: what the documents of one project hold, read from their files whenever a file is
     another than when it was read, and kept in the data folder of the program (data/items/<project>.json), never in
     the project or its repository. A cache that is not there, or cannot be read, is made again from the documents.
   - When a document is written and an item that is linked took another name in it, every other document that holds
     its id is told (an ItemEvent), and the tool of each updates its own document: the writes are part of the same
     command, so one Undo takes all of them back. The same messages carry a link: the items that are linked take one
     id and one name.

   Nothing here writes a file of the project or reads a disk: the program hands it its documents and its data folder
   (StoreLinks, src/core/platform/service/store-host.ts), it answers what the files are to become, and the program writes
   them as one command. */
import { Refused } from '../../../../../core/storage/backend';
import type { ItemsForm, ItemUpdate, LinkableItem } from '../../../../../core/platform/service/items';
import { asShortGuid, newShortGuid } from '../../../../../core/platform/ids';
import type {
  OpenedProject,
  StoreDocumentChange,
  StoreLinks,
  StoreNode,
  StoreRename,
} from '../../../../../core/platform/service/store-host';
import { perhaps, present } from '../../../../../core/platform/present';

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
const KEPT_VERSION = 2;

/* The items of a document with their ids as they are compared: an id a file held before ids were ShortGuids is read
   padded, or made from its text (asShortGuid, src/core/platform/ids.ts), so that an old id and the same id padded are
   one id. The key stays the tool's own, which it reads back in update. */
const compared = (items: readonly LinkableItem[]): LinkableItem[] =>
  items.map(item => (item.id === undefined ? item : { ...item, id: asShortGuid(item.id) }));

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

/** What linking changes: a document's text, or the name of a document that is linked with an item. */
export type LinkChange = DocumentChange | StoreRename;

/** The key a document is known by as an item of its own (Peter, 2026-12-15): a document is linked with items of other
    documents too, by its own id, and its name and theirs are kept the same. */
export const ITSELF = '@';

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
  /* the text its file has */
  text: string;
  document: unknown;
}

/* The items of a project that can be linked, as documents and their elements, kept up to date as files change. */
export class ItemIndex {
  private readonly documents = new Map<string, Indexed>();
  /* the elements that can be linked as documents, by their ids, as they were at the last refresh */
  private elements = new Map<string, Node>();
  /* the reading of the kept cache, which the first that needs it starts */
  private loading: Promise<void> | undefined;
  private keeping: Promise<void> = Promise.resolve();
  /* the refresh that is under way, which a second one waits for */
  private refreshing: Promise<void> | undefined;

  constructor(
    private readonly host: StoreLinks,
    private readonly project: OpenedProject,
    /* where the cache is kept in the program's data folder, outside the project; none keeps it nowhere */
    private readonly file?: string,
  ) {}

  private loaded(): Promise<void> {
    return (this.loading ??= this.load());
  }
  /* the cache as it was kept, where it can be read: a document that is no longer as it was then is read again */
  private async load(): Promise<void> {
    if (!this.file) {
      return;
    }
    try {
      const text = await this.host.kept(this.file);
      if (text === null) {
        return;
      }
      const kept = JSON.parse(text) as Kept;
      if (kept.version !== KEPT_VERSION || typeof kept.documents !== 'object') {
        return;
      }
      for (const [id, one] of Object.entries(kept.documents)) {
        if (typeof perhaps(one)?.path === 'string' && Array.isArray(one.items)) {
          this.documents.set(id, one);
        }
      }
    } catch {
      /* no cache, or one that cannot be read: it is made again from the documents */
    }
  }
  private keep(): void {
    const file = this.file;
    if (!file) {
      return;
    }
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
    await this.loaded();
    await this.project.disk.levelsRead();
    this.elements = new Map(this.host.elements(this.project).map(node => [node.id, node]));
    let changed = false;
    const there = new Set<string>();
    for (const node of this.holders()) {
      there.add(node.id);
      const form = present(this.formOf(node), 'this.formOf(node)');
      const was = this.documents.get(node.id);
      const seen = await this.host.seen(this.project, node);
      if (seen === undefined) {
        continue;
      }
      if (was && was.path === node.path && was.seen === seen) {
        continue;
      }
      this.documents.set(node.id, { path: node.path, seen, items: await this.itemsIn(node, form) });
      changed = true;
    }
    for (const id of [...this.documents.keys()]) {
      if (!there.has(id)) {
        this.documents.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.keep();
    }
  }
  /* the items of a document as its file holds them now; none where it cannot be read */
  private async itemsIn(node: Node, form: ItemsForm<unknown>): Promise<readonly LinkableItem[]> {
    try {
      const read = await this.host.read(this.project, node);
      if ('notText' in read || !read.text.trim()) {
        return [];
      }
      return compared(form.items(form.read(read.text)));
    } catch {
      return [];
    }
  }

  /** How many documents hold an id. */
  uses(id: string): number {
    let count = this.elementOf(id) ? 1 : 0;
    for (const one of this.documents.values()) {
      if (one.items.some(item => item.id === id)) {
        count++;
      }
    }
    return count;
  }
  /* the elements whose document holds an id */
  private holdersOf(id: string): Node[] {
    return [...this.documents.entries()]
      .filter(([, one]) => one.items.some(item => item.id === id))
      .flatMap(([nodeId]) => this.project.disk.node(nodeId) ?? []);
  }

  /* the element whose id an id is, where it is one that can be linked as a document */
  private elementOf(id: string): Node | undefined {
    return this.elements.get(id);
  }
  /* a document as an item of its own */
  private itself(node: Node): LinkableItem {
    return { key: ITSELF, id: node.id, name: node.found.name, path: [], what: 'Document' };
  }

  /** Every element that can be linked, each with itself as its first item and the items of its document that can be
      linked, and how many documents hold the id of each. */
  async linkables(): Promise<Array<{ node: Node; items: Array<LinkableItem & { uses: number }> }>> {
    await this.fresh();
    const elements = [...this.elements.values()];
    const listed = new Set(elements.map(node => node.id));
    return [...elements, ...this.holders().filter(node => !listed.has(node.id))].map(node => ({
      node,
      items: [this.itself(node), ...(this.documents.get(node.id)?.items ?? [])].map(item => ({
        ...item,
        uses: item.id ? this.uses(item.id) : 1,
      })),
    }));
  }

  /* The items refs name: a document itself (ITSELF), or an item of its document as its tool reads it now, which is
     opened into documents. Refused where two are of one document, or one is gone. */
  private async named(
    refs: readonly ItemRef[],
    documents: Map<string, Opened>,
    doing: string,
  ): Promise<Array<{ item: LinkableItem; node: Node; itself: boolean }>> {
    const seen = new Set<string>();
    const items: Array<{ item: LinkableItem; node: Node; itself: boolean }> = [];
    for (const ref of refs) {
      const node = this.project.disk.node(ref.itemId);
      if (!node) {
        throw new Refused('gone', 'A document of the items is no longer there.');
      }
      if (seen.has(node.id)) {
        throw new Refused('invalid', `Two items of ${node.found.name} cannot be ${doing}: they are in one document.`);
      }
      seen.add(node.id);
      if (ref.key === ITSELF) {
        if (!this.elementOf(node.id)) {
          throw new Refused('invalid', `${node.found.name} cannot be linked.`);
        }
        items.push({ item: this.itself(node), node, itself: true });
        continue;
      }
      const one = await this.opened(node);
      documents.set(node.id, one);
      const item = compared(one.form.items(one.document)).find(it => it.key === ref.key);
      if (!item) {
        throw new Refused('gone', `${node.found.name} no longer holds that item.`);
      }
      items.push({ item, node, itself: false });
    }
    return items;
  }

  /* a document as it is on disk now, read by its tool */
  private async opened(node: Node): Promise<Opened> {
    const form = this.formOf(node);
    if (!form) {
      throw new Refused('invalid', `The items of ${node.found.name} cannot be linked.`);
    }
    const read = await this.host.read(this.project, node);
    if ('notText' in read) {
      throw new Refused('invalid', `${node.path} cannot be read. ${read.notText}`);
    }
    let document: unknown;
    try {
      document = form.read(read.text);
    } catch (error) {
      throw new Refused(
        'invalid',
        `${node.path} cannot be read by its tool. ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const path = this.host.documentOf(this.project, node) ?? node.path;
    return { node, path, form, version: read.version, text: read.text, document };
  }

  /* The documents that follow messages: each that holds the id of one updates its own document (ItemsForm.update),
     and what it holds then is checked, so that no document holds an id twice. */
  private follow(
    documents: Map<string, Opened>,
    messages: ReadonlyMap<string, readonly ItemUpdate[]>,
  ): DocumentChange[] {
    const changes: DocumentChange[] = [];
    for (const [nodeId, updates] of messages) {
      const one = present(documents.get(nodeId), 'documents.get(nodeId)');
      let document = one.document;
      for (const update of updates) {
        const updated = one.form.update(document, update);
        if (updated === undefined) {
          throw new Refused('changed', `${one.node.found.name} no longer holds the item it held. Nothing was changed.`);
        }
        document = updated;
      }
      const ids = compared(one.form.items(document)).flatMap(item => (item.id ? [item.id] : []));
      const twice = ids.find((id, at) => ids.indexOf(id) !== at);
      if (twice) {
        throw new Refused(
          'invalid',
          `${one.node.found.name} would hold two items that share the id ${twice}: two items of one document cannot be linked. Nothing was changed.`,
        );
      }
      const written = one.form.write(document, one.text);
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
      if (except.has(node.id)) {
        continue;
      }
      if (!documents.has(node.id)) {
        documents.set(node.id, await this.opened(node));
      }
      const one = present(documents.get(node.id), 'documents.get(node.id)');
      /* the item as its tool knows it: its key, which may be an id of an older shape */
      const held = one.form
        .items(one.document)
        .find(item => item.id !== undefined && asShortGuid(item.id) === event.id);
      const update: ItemUpdate = {
        key: held?.key ?? event.id,
        ...(event.newId && event.newId !== event.id ? { newId: event.newId } : {}),
        ...(event.name !== undefined ? { name: event.name } : {}),
      };
      messages.set(node.id, [...(messages.get(node.id) ?? []), update]);
    }
  }

  /** What follows a write of a document's text, which has not been written yet: where a linked item took another name
      in it, every other document that holds its id is told, and what each of them is to become is answered. A
      document whose tool lets no item be linked, or that cannot be read, has nothing follow it. */
  async following(node: Node, written: string): Promise<LinkChange[]> {
    const form = this.formOf(node);
    if (!form) {
      return [];
    }
    await this.loaded();
    let before: readonly LinkableItem[];
    let after: readonly LinkableItem[];
    try {
      before = compared(await this.opened(node).then(one => form.items(one.document)));
      after = compared(form.items(form.read(written)));
    } catch {
      return [];
    }
    const renamed = after.filter(item => item.id && before.some(was => was.id === item.id && was.name !== item.name));
    if (!renamed.length) {
      return [];
    }
    await this.fresh();
    const documents = new Map<string, Opened>();
    const messages = new Map<string, ItemUpdate[]>();
    const renames: StoreRename[] = [];
    for (const item of renamed) {
      if (this.uses(present(item.id, 'item.id')) > 1) {
        await this.tell({ id: present(item.id, 'item.id'), name: item.name }, documents, messages, new Set([node.id]));
      }
      /* a document linked with it takes its name too */
      const element = this.elementOf(present(item.id, 'item.id'));
      if (element && element.id !== node.id && element.found.name !== item.name.trim()) {
        renames.push({ rename: element.id, name: item.name.trim() });
      }
    }
    return [...(messages.size ? this.follow(documents, messages) : []), ...renames];
  }

  /** What the documents that hold an item linked with an element become when the element takes another name: the
      item takes it too. */
  async renamed(nodeId: string, name: string): Promise<DocumentChange[]> {
    await this.fresh();
    if (this.uses(nodeId) < 2) {
      return [];
    }
    const documents = new Map<string, Opened>();
    const messages = new Map<string, ItemUpdate[]>();
    await this.tell({ id: nodeId, name }, documents, messages);
    return messages.size ? this.follow(documents, messages) : [];
  }

  /** What linking items makes of the documents: every one takes one id, that of an item that is linked already, or
      else the target's (a new one where the target has none yet), and one name; every other document that holds an id
      that goes, or the id that stays, is told. Two items of one document are refused. */
  async link(refs: readonly ItemRef[], name: string, target: number): Promise<{ id: string; changes: LinkChange[] }> {
    if (refs.length < 2) {
      throw new Refused('invalid', 'Linking takes two items or more.');
    }
    if (!(target >= 0 && target < refs.length)) {
      throw new Refused('invalid', 'The target is one of the items.');
    }
    const named = name.trim();
    if (!named) {
      throw new Refused('invalid', 'The linked item has a name.');
    }
    await this.fresh();
    const documents = new Map<string, Opened>();
    const items = await this.named(refs, documents, 'linked');
    const linked = [...new Set(items.flatMap(one => (one.item.id && this.uses(one.item.id) > 1 ? [one.item.id] : [])))];
    /* a document keeps its own id: what is linked with it takes it, and two documents are never linked */
    const ofDocuments = [
      ...new Set([
        ...items.flatMap(one => (one.itself ? [one.node.id] : [])),
        ...linked.filter(one => this.elementOf(one)),
      ]),
    ];
    if (ofDocuments.length > 1) {
      throw new Refused('invalid', 'Two documents cannot be linked with each other: each keeps its own id.');
    }
    const targetId = items[target].item.id;
    const chosen =
      ofDocuments[0] ?? (targetId && linked.includes(targetId) ? targetId : (linked[0] ?? targetId ?? newShortGuid()));
    const id = ofDocuments[0] ? chosen : this.fitting(chosen, items, documents);
    this.oneInEach(items, new Set([...linked, id]));
    for (const { node, itself } of items) {
      if (itself) {
        continue;
      }
      const form = present(documents.get(node.id), 'documents.get(node.id)').form;
      if (!form.accepts(id)) {
        throw new Refused(
          'invalid',
          `${node.found.name} cannot keep the id ${id}, which its file does not allow. Pick its item as the target instead.`,
        );
      }
    }
    const messages = new Map<string, ItemUpdate[]>();
    const own = new Set(items.map(one => one.node.id));
    for (const { item, node, itself } of items) {
      if (!itself) {
        messages.set(node.id, [{ key: item.key, ...(item.id !== id ? { newId: id } : {}), name: named }]);
      }
    }
    /* the document whose id they share takes the name too */
    const element = this.elementOf(id);
    const renames: StoreRename[] = element && element.found.name !== named ? [{ rename: element.id, name: named }] : [];
    /* the groups that go into this one, and the one that stays, each item of them with the name */
    for (const gone of linked.filter(one => one !== id)) {
      await this.tell({ id: gone, newId: id, name: named }, documents, messages, own);
    }
    await this.tell({ id, name: named }, documents, messages, own);
    for (const nodeId of messages.keys()) {
      const one = present(documents.get(nodeId), 'documents.get(nodeId)');
      if (!one.form.accepts(id)) {
        throw new Refused('invalid', `${one.node.found.name} cannot keep the id ${id}, which its file does not allow.`);
      }
    }
    return { id, changes: [...this.follow(documents, messages), ...renames] };
  }

  /* The id that linked items take: the one chosen, or, where the file of one of them does not allow it, a new
     ShortGuid, which the items and every
     item linked with them take instead; the id of a document is never replaced. */
  private fitting(
    chosen: string,
    items: ReadonlyArray<{ node: Node }>,
    documents: ReadonlyMap<string, Opened>,
  ): string {
    const fits = (id: string): boolean =>
      items.every(({ node }) => present(documents.get(node.id), 'documents.get(node.id)').form.accepts(id));
    if (fits(chosen)) {
      return chosen;
    }
    for (let tries = 0; tries <= 20; tries++) {
      const id = newShortGuid();
      if (fits(id) && this.uses(id) === 0) {
        return id;
      }
    }
    return chosen;
  }

  /* An item is linked with at most one item of each document: refused where what is linked now, with every item that
     holds one of the ids that join, would put two items of one document under one id. */
  private oneInEach(items: ReadonlyArray<{ item: LinkableItem; node: Node }>, joining: ReadonlySet<string>): void {
    const keys = new Map<string, Set<string>>();
    const add = (nodeId: string, key: string): void => void keys.set(nodeId, (keys.get(nodeId) ?? new Set()).add(key));
    for (const { item, node } of items) {
      add(node.id, item.key);
    }
    for (const [nodeId, one] of this.documents) {
      for (const item of one.items) {
        if (item.id && joining.has(item.id)) {
          add(nodeId, item.key);
        }
      }
    }
    for (const [nodeId, held] of keys) {
      if (held.size > 1) {
        throw new Refused(
          'invalid',
          `${this.project.disk.node(nodeId)?.found.name ?? 'A document'} would have two items in one link: an item is linked with at most one item of each document. Nothing was changed.`,
        );
      }
    }
  }

  /** What unlinking items makes of the documents: the items named, all holding one id that other documents hold too,
      take one new id together, which each of their files allows, and the documents that are not named keep the id.
      Names stay as they are. Refused where the items are of one document, hold different ids, or are all that hold
      the id. */
  async unlink(refs: readonly ItemRef[]): Promise<{ id: string; changes: LinkChange[] }> {
    if (!refs.length) {
      throw new Refused('invalid', 'Unlinking takes one item or more.');
    }
    await this.fresh();
    let documents = new Map<string, Opened>();
    let items = await this.named(refs, documents, 'unlinked');
    /* a document keeps its own id: where it is among those that leave, the others leave it instead */
    const document = items.find(one => one.itself);
    if (document) {
      const named = new Set(items.map(one => one.node.id));
      const others: ItemRef[] = [...this.documents.entries()].flatMap(([nodeId, one]) =>
        named.has(nodeId)
          ? []
          : one.items.filter(item => item.id === document.node.id).map(item => ({ itemId: nodeId, key: item.key })),
      );
      if (items.some(one => one.item.id !== document.node.id)) {
        throw new Refused('invalid', 'The items are not linked with each other: they hold different ids.');
      }
      if (!others.length) {
        throw new Refused('invalid', 'Every document that holds the item would leave it: leave at least one linked.');
      }
      documents = new Map();
      items = await this.named(others, documents, 'unlinked');
    }
    const was = items[0].item.id;
    if (!was || this.uses(was) < 2) {
      throw new Refused('invalid', `"${items[0].item.name}" is not linked.`);
    }
    if (items.some(one => one.item.id !== was)) {
      throw new Refused('invalid', 'The items are not linked with each other: they hold different ids.');
    }
    if (items.length >= this.uses(was)) {
      throw new Refused('invalid', 'Every document that holds the item would leave it: leave at least one linked.');
    }
    const fits = (id: string): boolean =>
      items.every(({ node }) => present(documents.get(node.id), 'documents.get(node.id)').form.accepts(id));
    let id = newShortGuid();
    for (let tries = 0; !fits(id) || this.uses(id) > 0; tries++) {
      if (tries > 20) {
        throw new Refused('invalid', 'No new id fits the files of the items. Nothing was changed.');
      }
      id = newShortGuid();
    }
    const messages = new Map<string, ItemUpdate[]>(
      items.map(({ item, node }) => [node.id, [{ key: item.key, newId: id }]]),
    );
    return { id, changes: this.follow(documents, messages) };
  }
}

/** Where the index of a project is kept: in the data folder of the program, outside every repository. */
export const itemsCacheOf = (projectId: string): string => `items/${projectId}.json`;
