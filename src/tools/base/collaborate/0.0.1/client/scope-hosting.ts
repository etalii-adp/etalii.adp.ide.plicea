/* Shares a part of the hierarchy: its documents, and what guests do in them. */
import {
  type EndedWhy,
  type Link,
  type SharedItem,
  linkTo,
} from '../../../../ide/ide-collaboration/0.0.1/client/public';
import type { Item } from '../../../../../core/client/portal/tool/kit';
import { PLAIN_FILE } from './documents';
import { MOST_FILES, MOST_PLAIN, drawsCanvas, isShared } from './session';
import { sharedFormOf } from '../service/forms';
import { nth } from '../../../../../core/platform/present';
import { ScopeFiles } from './scope-hosting/scope-files';

/* One collaboration of a hierarchy: an area or a group, the canvas of it and of each area and group under it, and every
   item under it whose tool collaborates, with the items above them, which a guest sees and cannot open. An item that
   is added under it, or taken away, is shown to the guests or taken from them; so is a rename or a move. */
export class ScopeHosting extends ScopeFiles {
  /* the items a guest sees: the path to the item that is shared, which it cannot open, and under it every item whose
     tool collaborates, with the ones that lead to them */
  protected override items(): SharedItem[] {
    const items: SharedItem[] = [];
    const open = new Map<string, Item>();
    let many = 0;
    const shared = (item: Item, parent: string, opens: boolean): SharedItem => ({
      id: item.id,
      parent,
      name: item.name,
      kind: item.kind,
      ...(item.icon ? { icon: item.icon } : {}),
      ...(item.colour ? { colour: item.colour } : {}),
      ...(opens && item.tools?.length ? { tools: [...item.tools] } : {}),
      open: opens,
    });
    const above: Item[] = [];
    for (let at = this.root.parent; at; at = at.parent) {
      above.unshift(at);
    }
    above.forEach((item, at) => items.push(shared(item, at ? nth(above, at - 1).id : '', false)));
    /* an item and what is under it, where any of it is shared: answers whether it is */
    const walk = (item: Item, parent: string): boolean => {
      /* of the source files, as many as are shared: the ones past them are not */
      const counted = !!sharedFormOf(item.kind)?.many;
      const opens = isShared(item.kind) && !(counted && ++many > MOST_FILES);
      const children = item.children ? (this.page.children?.(item, this) ?? item.children) : undefined;
      const mine = shared(item, parent, opens);
      const at = items.push(mine);
      let any = false;
      for (const child of children ?? []) {
        any = walk(child, item.id) || any;
      }
      if (item.files?.length && isShared(PLAIN_FILE)) {
        const files = this.filesOf(item, Math.min(MOST_FILES - many, MOST_PLAIN - this.plain.size));
        many += files.length;
        items.push(...files);
        any ||= files.length > 0;
      }
      if (opens || any) {
        if (opens) {
          open.set(item.id, item);
        }
        return true;
      }
      items.splice(at - 1);
      return false;
    };
    this.plain.clear();
    this.plainText = 0;
    walk(this.root, above.at(-1)?.id ?? '');
    /* the items the documents show besides, as the GeoJSON data of a map view, with the items above them */
    const listed = new Set(items.map(one => one.id));
    for (const item of [...open.values()]) {
      const companions = sharedFormOf(item.kind)?.companions;
      const doc = companions && this.page.doc(item);
      if (!companions || doc === undefined) {
        continue;
      }
      for (const id of companions(doc)) {
        const companion = this.page.byId?.(id);
        if (!companion || open.has(id) || !isShared(companion.kind)) {
          continue;
        }
        const path: Item[] = [];
        for (let at: Item | null = companion; at && !listed.has(at.id); at = at.parent) {
          path.unshift(at);
        }
        for (const one of path) {
          const opens = one === companion;
          items.push(shared(one, one.parent?.id ?? '', opens));
          listed.add(one.id);
          if (opens) {
            open.set(one.id, one);
          }
        }
        if (!path.includes(companion)) {
          /* listed already, above the item that is shared: it opens now */
          const at = items.findIndex(one => one.id === id);
          items[at] = { ...nth(items, at), open: true };
          open.set(id, companion);
        }
      }
    }
    this.open = open;
    return items;
  }
  /* the document of an item as the page holds it: its canvas, with the cards a guest sees, or its content */
  protected override docOf(item: Item): unknown {
    if (!item.children || !drawsCanvas(item)) {
      const form = sharedFormOf(item.kind);
      /* a level that holds nothing, as a link that leads nowhere, has no canvas to share */
      return form && !form.canvas ? this.documents.read(item, form) : undefined;
    }
    const shown = new Set((this.page.children?.(item, this) ?? item.children).map(child => child.id));
    return this.page.canvas?.(item, shown);
  }
  address(link: Link): string {
    return linkTo(this.page.sharedView(), {
      room: this.collaboration.room,
      link: link.code,
      host: this.collaboration.hostKey,
    });
  }
  override async stop(why?: EndedWhy): Promise<void> {
    this.unarrive();
    this.unchanged();
    this.page.release?.(this);
    clearInterval(this.ticking);
    await this.collaboration.stop(why);
  }
}
