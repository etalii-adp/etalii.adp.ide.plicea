/* The HTML document (etalii.adp spec 107): its body shown as it looks, with its own style, and typed in where it is
   read, one block at a time. Which blocks a text has, what each shows and how it is written back is blocks.ts,
   which reads HTML as a browser does; the rich view is the kit's. What the document's style sheets say is made safe as
   a web page's is (the kit's safeSheet) and reaches the document and nothing of the IDE: its rules are scoped to the
   document's element, and a rule of its root or its body is one of that element. */
import { h } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { blocksOf, shownOfBlock, type Block } from './shown-of';
import { formOf, lastBlock, stylesOf, writeBlock } from './blocks';
import type { HtmlDocument } from '../document';
import {
  draw,
  richLinks,
  RichText,
  safeSheet,
  Widths,
  type Doing,
  type Item,
  type RichFormat,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';

/* HTML as the rich view reads and writes it; a body without a block has one after its end, to type in */
const HTML: RichFormat<Block> = {
  blocks: text => {
    const blocks = blocksOf(text);
    return blocks.length ? blocks : [lastBlock(text)];
  },
  shown: (block, text) => shownOfBlock(block, text),
  write: (text, block, shown) => writeBlock(text, block, shown),
  form: (text, block, form) => formOf(text, block, form),
  forms: ['h1', 'h2', 'h3', 'p', 'ul', 'ol', 'quote', 'pre', 'rule'],
};

/* the element the rules of a document are scoped to */
const SCOPE = '.htmldoc .rich-doc';
const ROOTS = /^(?::root|html|body)$/i;

/* the rules of a document's style sheets, made safe and scoped to the document's element */
function scoped(css: string): CSSStyleSheet {
  const safe = safeSheet(css);
  const rules = Array.from(safe.cssRules, rule =>
    rule instanceof CSSStyleRule
      ? `${rule.selectorText
          .split(',')
          .map(part => (ROOTS.test(part.trim()) ? ':scope' : part))
          .join(',')} { ${rule.style.cssText} }`
      : rule.cssText,
  );
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`@scope (${SCOPE}) { ${rules.join('\n')} }`);
  return sheet;
}

/* the document's style, in use while the document shows */
function Styled({ css }: { css: string }): null {
  const sheet = useMemo(() => scoped(css), [css]);
  useEffect(() => {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(one => one !== sheet);
    };
  }, [sheet]);
  return null;
}

/* writes the text of a document as one change, made from the text from */
const written = (host: ToolHost, item: Item) => (text: string, label: string, from: string) =>
  void host.shell.editSeveral(() => [{ item, doc: text, from }], label);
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

/* the width each document is looked at in, once one was chosen, by its id: kept while the page is open */
const widths = new Map<string, number>();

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
  const doc = host.hierarchy.doc<HtmlDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  const text = typeof doc === 'string' ? doc : '';
  draw(
    area,
    h('div', { class: 'htmldoc-wrap' }, [
      h(Styled, { css: stylesOf(text) }),
      h(Widths, {
        id: 'htmldoc-dev',
        width: widths.get(item.id) ?? null,
        setWidth: (width: number) => {
          widths.set(item.id, width);
          view(area, item, host);
        },
      }),
      h(RichText<Block>, {
        key: item.id,
        text,
        format: HTML,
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
        className: 'htmldoc',
        width: widths.get(item.id) ?? null,
      }),
    ]),
  );
};
