/* The items of every document, kept in step with the files. */
import {
  type DocumentChange,
  ITSELF,
  type Indexed,
  type ItemEvent,
  type ItemRef,
  KEPT_VERSION,
  type Kept,
  type LinkChange,
  type Node,
  type Opened,
  compared,
} from '../index';
import type { OpenedProject, StoreLinks, StoreRename } from '../../../../../../core/platform/service/store-host';
import { perhaps, present } from '../../../../../../core/platform/present';
import { ignored } from '../../../../../../core/log';
import type { ItemUpdate, ItemsForm, LinkableItem } from '../../../../../../core/platform/service/items';
import { Refused } from '../../../../../../core/storage/backend';
import { asShortGuid } from '../../../../../../core/platform/ids';

/** The items of every document, kept in step with the files. */
export abstract class HeldItems {
  protected readonly documents = new Map<string, Indexed>();
  /* the elements that can be linked as documents, by their ids, as they were at the last refresh */
  private elements = new Map<string, Node>();
  /* the reading of the kept cache, which the first that needs it starts */
  private loading: Promise<void> | undefined;
  private keeping: Promise<void> = Promise.resolve();
  /* the refresh that is under way, which a second one waits for */
  private refreshing: Promise<void> | undefined;
  private readonly host: StoreLinks;
  protected readonly project: OpenedProject;
  /* where the cache is kept in the program's data folder, outside the project; none keeps it nowhere */
  private readonly file?: string | undefined;
  constructor(host: StoreLinks, project: OpenedProject, file?: string) {
    this.host = host;
    this.project = project;
    this.file = file;
  }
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
    } catch (error) {
      /* no cache, or one that cannot be read: it is made again from the documents */ ignored('ide-links/item-index')(
        error,
      );
    }
  }
  private keep(): void {
    const file = this.file;
    if (!file) {
      return;
    }
    const kept: Kept = { version: KEPT_VERSION, documents: Object.fromEntries(this.documents) };
    this.keeping = this.keeping
      .then(() => this.host.keep(file, JSON.stringify(kept)))
      .catch(ignored('ide-links/item-index'));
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
  protected elementOf(id: string): Node | undefined {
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
  protected async named(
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
  protected follow(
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
  protected async tell(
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
}
