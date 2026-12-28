/* The index of the items of a project that can be linked to, kept while its files change. */
import type { DocumentChange, ItemRef, LinkChange, Node, Opened } from './index';
import type { StoreRename } from '../../../../../core/platform/service/store-host';
import { nth, present } from '../../../../../core/platform/present';
import type { ItemUpdate, LinkableItem } from '../../../../../core/platform/service/items';
import { Refused } from '../../../../../core/storage/backend';
import { newShortGuid } from '../../../../../core/platform/ids';
import { HeldItems } from './item-index/items-held';

/* The items of a project that can be linked, as documents and their elements, kept up to date as files change. */
export class ItemIndex extends HeldItems {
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
    const targetId = nth(items, target).item.id;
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
    const was = nth(items, 0).item.id;
    if (!was || this.uses(was) < 2) {
      throw new Refused('invalid', `"${nth(items, 0).item.name}" is not linked.`);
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
