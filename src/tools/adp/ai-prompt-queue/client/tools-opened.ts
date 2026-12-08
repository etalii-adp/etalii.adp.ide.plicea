/* The prompt queue (etalii.adp spec 111): its file shown as the designer of its entries (tools-view.tsx), which
   writes every change as one change of the text, and keeps a person's filter of it in this browser. */
import { h } from 'preact';
import { capability, host } from '../../../../client/common/tool/host';
import { draw, type Edits, type Item, type Tool } from '../../../../client/common/tool/kit';
import type { PromptQueueDocument } from '../tools-document';
import { filterOf } from './tools-filter';
import { QueueView, type Together } from './tools-view.tsx';

/* what this tool needs of the page besides the core of the contract: the Edit menu and its keys */
const edits = capability('edits');
const takes = (what: () => Edits): void => {
  try {
    edits.takes(what);
  } catch {
    /* a page without an Edit menu, as a shared view is, has the context menu alone */
  }
};

/* a queue can be shared with others (spec 102) */
const collaborate = capability('collaborate');
const togetherOf = (item: Item): Together => ({
  offer: () => collaborate.offer(item),
  presence: () => collaborate.presence(item),
  watch: changed => collaborate.watch(item, changed),
  report: what => collaborate.report(item, what),
  follow: id => collaborate.follow(item, id),
});

/* the name the filter of a queue is kept under in this browser */
const LOOK = (id: string): string => `prompt-queue-filter-${id}`;

export const view: Tool = (area, item) => {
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
      edits: takes,
      together: togetherOf(item),
    }),
  );
};
