/* The prompt queue (etalii.adp spec 111): its file shown as the designer of its entries (tools-view.tsx), which
   writes every change as one change of the text, and keeps a person's filter of it in this browser. */
import { h } from 'preact';
import { draw, type Edits, type Item, type Tool, type ToolHost } from '../../../../client/common/tool/kit';
import type { PromptQueueDocument } from '../tools-document';
import { filterOf } from './tools-filter';
import { QueueView, type Together } from './tools-view.tsx';

const takes = (host: ToolHost, what: () => Edits): void => {
  try {
    host.capability('edits').takes(what);
  } catch {
    /* a page without an Edit menu, as a shared view is, has the context menu alone */
  }
};

const togetherOf = (host: ToolHost, item: Item): Together => ({
  offer: () => host.capability('collaborate').offer(item),
  presence: () => host.capability('collaborate').presence(item),
  watch: changed => host.capability('collaborate').watch(item, changed),
  report: what => host.capability('collaborate').report(item, what),
  follow: id => host.capability('collaborate').follow(item, id),
});

/* the name the filter of a queue is kept under in this browser */
const LOOK = (id: string): string => `prompt-queue-filter-${id}`;

export const view: Tool = (area, item, host) => {
  const doc = host.stores.doc<PromptQueueDocument>(item);
  if (doc === undefined) {
    host.documents.waiting(area, item);
    return;
  }
  draw(
    area,
    h(QueueView, {
      key: item.id,
      text: typeof doc === 'string' ? doc : '',
      locked: host.items.lockedWhy(item) ?? host.items.unwritable(item),
      write: (text, label, from) => void host.documents.editSeveral(() => [{ item, doc: text, from }], label),
      menu: host.ui.menu,
      toast: message => host.ui.toast(message),
      clipboard: text => navigator.clipboard.writeText(text),
      kept: filterOf(host.window.looked(LOOK(item.id))),
      keep: filter => host.window.look(LOOK(item.id), filter.conditions.length || filter.search ? filter : null),
      edits: what => takes(host, what),
      together: togetherOf(host, item),
    }),
  );
};
