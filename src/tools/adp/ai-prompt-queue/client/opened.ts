/* The prompt queue (etalii.adp spec 111): its file shown as the designer of its entries (view.tsx), which
   writes every change as one change of the text, and keeps a person's tab, search and width of the Type column in this
   browser. */
import { h } from 'preact';
import { draw, type Edits, type Item, type Tool, type ToolHost } from '../../../../core/client/common/tool/kit';
import type { PromptQueueDocument } from '../document';
import { filterOf, widthOf } from './filter';
import { QueueView, type Together } from './view.tsx';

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

/* the names the tab and search, and the width of the Type column, of a queue are kept under in this browser */
const LOOK = (id: string): string => `prompt-queue-filter-${id}`;
const WIDTH = (id: string): string => `prompt-queue-type-width-${id}`;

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
      keep: filter =>
        host.window.look(
          LOOK(item.id),
          filter.tab !== 'all' || filter.search || filter.sort !== 'none' ? filter : null,
        ),
      typeWidth: widthOf(host.window.looked(WIDTH(item.id))),
      keepTypeWidth: width => host.window.look(WIDTH(item.id), width),
      edits: what => takes(host, what),
      together: togetherOf(host, item),
    }),
  );
};
