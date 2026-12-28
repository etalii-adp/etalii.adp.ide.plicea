/* The Markdown document (etalii.adp spec 107): its text shown as rich text, in which a person types where they read,
   one block at a time. Which blocks a text has, what each shows and how it is written back is blocks.ts; the
   rich view is the kit's. */
import { h } from 'preact';
import { blocksWithin, formOf, lastBlock, shownOfBlock } from './blocks';
import type { MarkdownDocument } from '../document';
import {
  draw,
  richLinks,
  RichText,
  type Doing,
  type Item,
  type RichFormat,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import type { Block } from './blocks/shapes';
import { writeBlock } from './blocks/writing';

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
  void host.shell.editSeveral(() => [{ item, doc: text, from }], label);

/* the links of a document: the page's dialog, menu and items */
const linksOf = (host: ToolHost, item: Item) =>
  richLinks(
    {
      dialog: host.shell.dialog,
      menu: host.shell.menu,
      byPath: host.hierarchy.byPath,
      open: item => {
        host.shell.openDoc(item);
      },
    },
    item,
  );

const togetherOf = (host: ToolHost, item: Item) => ({
  offer: () => host.collaboration.offer(item),
  presence: () => host.collaboration.presence(item),
  watch: (changed: () => void) => host.collaboration.watch(item, changed),
  report: (what: Doing) => {
    host.collaboration.report(item, what);
  },
  follow: (id: string | null) => {
    host.collaboration.follow(item, id);
  },
});

export const view: Tool = (area, item, host) => {
  const doc = host.hierarchy.doc<MarkdownDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  draw(
    area,
    h(RichText<Block>, {
      key: item.id,
      text: typeof doc === 'string' ? doc : '',
      format: MARKDOWN,
      locked: host.hierarchy.unwritable(item),
      write: written(host, item),
      undo: redo => {
        host.shell.undo(redo);
      },
      picture: (address: string) => host.shell.picture(item, address),
      merged: host.shell.merged,
      together: togetherOf(host, item),
      menu: host.shell.menu,
      ...linksOf(host, item),
      className: 'markdown',
    }),
  );
};
