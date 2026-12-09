/* The Markdown document (etalii.adp spec 107): its text shown as rich text, in which a person types where they read,
   one block at a time. Which blocks a text has, what each shows and how it is written back is tools-blocks.ts; the
   rich view is the kit's. */
import { h } from 'preact';
import { blocksWithin, formOf, lastBlock, shownOfBlock, writeBlock, type Block } from './tools-blocks';
import type { MarkdownDocument } from '../tools-document';
import {
  draw,
  richLinks,
  RichText,
  type Doing,
  type Item,
  type RichFormat,
  type Tool,
  type ToolHost,
} from '../../../../client/common/tool/kit';

/* Markdown as the rich view reads and writes it; a text without a block has one after its end, to type in */
const MARKDOWN: RichFormat<Block> = {
  blocks: text => {
    /* a large text is read in parts, as many as 25 ms allow, and the rest a moment later */
    const blocks = blocksWithin(text, 25);
    return blocks.length ? blocks : [lastBlock(text)];
  },
  shown: (block, text) => shownOfBlock(block, text),
  write: (text, block, shown) => writeBlock(text, block, shown),
  form: (text, block, form) => formOf(text, block, form),
  forms: ['h1', 'h2', 'h3', 'p', 'ul', 'ol', 'check', 'quote', 'pre', 'rule'],
};

/* writes the text of a document as one change, made from the text from */
const written = (host: ToolHost, item: Item) => (text: string, label: string, from: string) =>
  void host.documents.editSeveral(() => [{ item, doc: text, from }], label);

/* the links of a document: the page's dialog, menu and items */
const linksOf = (host: ToolHost, item: Item) =>
  richLinks({ ...host.ui, byPath: host.items.byPath, open: item => host.open.openDoc(item) }, item);

const togetherOf = (host: ToolHost, item: Item) => ({
  offer: () => host.capability('collaborate').offer(item),
  presence: () => host.capability('collaborate').presence(item),
  watch: (changed: () => void) => host.capability('collaborate').watch(item, changed),
  report: (what: Doing) => host.capability('collaborate').report(item, what),
  follow: (id: string | null) => host.capability('collaborate').follow(item, id),
});

export const view: Tool = (area, item, host) => {
  const doc = host.stores.doc<MarkdownDocument>(item);
  if (doc === undefined) {
    host.documents.waiting(area, item);
    return;
  }
  draw(
    area,
    h(RichText<Block>, {
      key: item.id,
      text: typeof doc === 'string' ? doc : '',
      format: MARKDOWN,
      locked: host.items.unwritable(item),
      write: written(host, item),
      undo: redo => host.documents.undo(redo),
      picture: (address: string) => host.documents.picture(item, address),
      merged: host.documents.merged,
      together: togetherOf(host, item),
      menu: host.ui.menu,
      ...linksOf(host, item),
      className: 'markdown',
    }),
  );
};
