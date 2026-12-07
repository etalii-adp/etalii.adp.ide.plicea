/* Designer: portal pages, shown as they will look. */
import { h } from 'preact';
import { Page } from './tools-view.tsx';
import { known, sectionIdOf, type PageDocument } from './tools-document';
import { kind } from '../../../../service/tools/adp/web-page/disk/tools-kind';
import { starter } from '../../../../service/tools/adp/web-page/disk/tools-starter';
import { capability, host } from '../../../common/tool/host';
import {
  $$,
  added,
  draw,
  escapeHtml,
  type DeepReadonly,
  type Item,
  type Point,
  type PropRow,
  type PropSheet,
  type Tool,
} from '../../../common/tool/kit';
/* what this tool needs of the page besides the core of the contract (src/client/common/tool/contract.ts) */
const needs = { toolbox: capability('toolbox') } as const;

type Section = PageDocument['sections'][number];
/* a page without a section is one empty section */
const EMPTY: Section = {
  type: 'drop',
  name: 'Empty section',
  html: '<div>Drag a component here.</div>',
  binding: 'Static',
  refresh: 'On load',
};

/* the page that shows, the width it is looked at in, once one was chosen, the section that was clicked, by its place,
   and the sheet the Properties were given for it; another page starts without them */
let showing = '';
let width: number | null = null;
let picked = -1;
let shown: PropSheet | null = null;

/* True where a page has no document to draw: its files cannot be read as one page, and it says why. No page is drawn
   of a part of it, nor the empty page of one nothing was written of yet (spec 099, FR-017). */
const unreadPage = (item: Item, doc: DeepReadonly<PageDocument> | null): boolean =>
  host.documents.unread(item, doc) || (doc === null && !!host.stores.project.content.state(item)?.notText);

/* draws the designer of a page, or that its document is on its way */
function paint(area: HTMLElement, item: Item): void {
  const doc = host.stores.project.content.doc<PageDocument>(item);
  if (doc === undefined) {
    host.documents.waiting(area, item);
    return;
  }
  if (unreadPage(item, doc)) {
    host.documents.unreadable(area, item);
    return;
  }
  draw(
    area,
    h(Page, {
      key: item.id,
      sections: sectionsOf(doc),
      /* a page nothing was written of yet looks as a new one does */
      css: doc?.css ?? starter().css,
      width,
      picked,
      setWidth: chosen => {
        width = chosen;
        paint(area, item);
      },
      pick: at => pick(area, item, at),
      open: at => {
        const own = ownOf(doc?.sections[at]);
        if (own) host.open.openDoc(own, own.children ? 'canvas' : 'editor');
      },
    }),
  );
}

/* the sections a page shows */
const sectionsOf = (doc: DeepReadonly<PageDocument> | null): readonly DeepReadonly<Section>[] =>
  doc?.sections.length ? doc.sections : [EMPTY];

/* the item of the project a section is, where its component is one of the project's own */
const ownOf = (section: DeepReadonly<Section> | undefined): Item | undefined =>
  section?.component ? host.items.byId(section.component) : undefined;

/* where a component of the project is from: the folder or the repository it is linked in from, at the branch or
   version it follows, or else the level it is in */
const fromOf = (own: Item): string =>
  own.link
    ? `${(own.link.root || own.link.repo).split('/').pop()!.replace('.git', '')} @ ${own.link.ref}`
    : own.parent
      ? own.parent.name + ', in this project'
      : 'This project';

/* what the Properties show of the section at a place, as the page is now; nothing where the page has no such section
   or cannot be read */
function sheetOf(item: Item, at: number): PropSheet | null {
  const doc = host.stores.project.content.doc<PageDocument>(item);
  if (doc === undefined || unreadPage(item, doc)) return null;
  const sections = sectionsOf(doc);
  const section = sections[at];
  if (!section) return null;
  const own = ownOf(section);
  const place: PropRow = ['Position', at + 1 + ' of ' + sections.length];
  /* of a section nothing is known of beside its HTML: its name and its place */
  if (!known(section))
    return {
      icon: 'puzzle',
      title: section.name,
      subtitle: 'Section on ' + item.name,
      groups: [['Component', [['Name', section.name], place]]],
    };
  /* where its component is from: the item it names, or else where the page says its components are from */
  const from: PropRow = own
    ? ['From', fromOf(own)]
    : section.component
      ? ['From', 'The component is not found', 1]
      : ['From', doc?.from ?? ''];
  return {
    icon: 'puzzle',
    title: section.name,
    subtitle: 'Section on ' + item.name,
    groups: [
      ['Component', [['Name', section.name], from, place]],
      [
        'Data',
        [
          ['Binding', section.binding, section.unbound ? 1 : 0],
          ['Refresh', section.refresh],
        ],
      ],
      [
        'Layout',
        [
          ['Width', 'Full'],
          ['Spacing', 'Comfortable'],
          ['Visible on', 'Desktop, tablet, phone'],
        ],
      ],
    ],
  };
}

/* Marks a section and shows it in the Properties, as a click on it does. The Properties read the sheet again when
   they are drawn again, for as long as it is this section they show: a page that follows its files says what the
   section is by then. */
function pick(area: HTMLElement, item: Item, at: number): void {
  const sheet = sheetOf(item, at);
  if (!sheet) return;
  picked = at;
  shown = sheet;
  paint(area, item);
  host.open.inspect(sheet, () => {
    const again = showing === item.id && picked === at ? sheetOf(item, at) : null;
    if (again) shown = again;
    return again;
  });
}

/* Adds a section that shows a component, and selects it. Dropped at a point of the page, it goes before the section
   whose lower half, or anything under it, the point is over; without a point it goes last, before the footer when the
   page ends with one. Its element has an id made of its name that no other section of the page has: what its line in
   the page's .adp names it by. */
function add(area: HTMLElement, item: Item, component: string, at?: Point): Promise<void> {
  let made = -1;
  const boxes = $$('.bk', area).map(block => block.getBoundingClientRect());
  return host.documents
    .edit<PageDocument>(item, starter(), doc => {
      const under = at ? boxes.findIndex(box => at.y < box.top + box.height / 2) : -1;
      const last = doc.sections.length - 1;
      made = at
        ? under < 0
          ? doc.sections.length
          : Math.min(under, doc.sections.length)
        : last >= 0 && doc.sections[last].type === 'footer'
          ? last
          : doc.sections.length;
      const id = sectionIdOf(component, doc);
      doc.sections.splice(made, 0, {
        id,
        type: 'drop',
        name: component,
        html: `<section id="${id}"><div>${escapeHtml(component)}</div></section>`,
        binding: 'Static',
        refresh: 'On load',
      });
    })
    .then(() =>
      added(
        area,
        '.pg',
        made,
        host.stores.project.content.doc<PageDocument>(item)?.sections[made]?.name === component,
        section => pick(area, item, section),
      ),
    );
}

export const view: Tool = (area, item) => {
  /* The same page drawn again, as when it follows its files, keeps its width, and its marked section for as long as
     the Properties show it; a section that is gone by then is no longer marked. */
  if (showing !== item.id) width = null;
  if (showing !== item.id || !shown || host.window.inspected() !== shown || !sheetOf(item, picked)) {
    if (showing === item.id) host.open.uninspect(shown);
    picked = -1;
    shown = null;
  }
  showing = item.id;
  const doc = host.stores.project.content.doc<PageDocument>(item);
  needs.toolbox.offers(
    item,
    'the page',
    [
      {
        title: 'Components',
        entries: (doc?.components ?? []).map(component => ({
          id: component,
          label: component,
          icon: 'puzzle',
          colour: 'purple',
        })),
      },
    ],
    (entry, at) => add(area, item, entry, at),
  );
  paint(area, item);
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'designer'] as const;
/* as text it is its page.html, the file its sections are in */
export const textFile = kind.stored[0];

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb } from './tools-view.tsx';
