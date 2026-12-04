/* Designer: portal pages, shown as they will look. */
import { h } from 'preact';
import { $$, draw, escapeHtml } from '../../../common/dom';
import { byId } from '../../../ide/model';
import { inspect, openDoc } from '../../../ide/open';
import { project } from '../../../ide/storage';
import { toolOffers } from '../../../ide/toolbox';
import type { DeepReadonly, Item, Point, PropRow } from '../../../ide/types';
import { Page } from './tools-view.tsx';
import { added, edit, waiting, type Tool } from '../../../ide/tools/shared';
import { known, sectionIdOf, type PageDocument } from './tools-document';
import { starter } from './tools-starter';

type Section = PageDocument['sections'][number];
/* a page without a section is one empty section */
const EMPTY: Section = {
  type: 'drop',
  name: 'Empty section',
  html: '<div>Drag a component here.</div>',
  binding: 'Static',
  refresh: 'On load',
};

/* the width the page is looked at in, once one was chosen, and the section that was clicked, by its place; a page that
   is drawn afresh starts without either */
let width: number | null = null;
let picked = -1;

/* draws the designer of a page, or that its document is on its way */
function paint(area: HTMLElement, item: Item): void {
  const doc = project.content.doc<PageDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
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
        if (own) openDoc(own, own.children ? 'canvas' : 'editor');
      },
    }),
  );
}

/* the sections a page shows */
const sectionsOf = (doc: DeepReadonly<PageDocument> | null): readonly DeepReadonly<Section>[] =>
  doc?.sections.length ? doc.sections : [EMPTY];

/* the item of the project a section is, where its component is one of the project's own */
const ownOf = (section: DeepReadonly<Section> | undefined): Item | undefined =>
  section?.component ? byId(section.component) : undefined;

/* where a component of the project is from: the folder or the repository it is linked in from, at the branch or
   version it follows, or else the level it is in */
const fromOf = (own: Item): string =>
  own.link
    ? `${(own.link.root || own.link.repo).split('/').pop()!.replace('.git', '')} @ ${own.link.ref}`
    : own.parent
      ? own.parent.name + ', in this project'
      : 'This project';

/* marks a section and shows it in the Properties, as a click on it does */
function pick(area: HTMLElement, item: Item, at: number): void {
  const doc = project.content.doc<PageDocument>(item);
  const sections = sectionsOf(doc ?? null);
  const section = sections[at];
  if (!section) return;
  picked = at;
  paint(area, item);
  const own = ownOf(section);
  const place: PropRow = ['Position', at + 1 + ' of ' + sections.length];
  /* of a section nothing is known of beside its HTML: its name and its place */
  if (!known(section)) {
    inspect({
      icon: 'puzzle',
      title: section.name,
      subtitle: 'Section on ' + item.name,
      groups: [['Component', [['Name', section.name], place]]],
    });
    return;
  }
  /* where its component is from: the item it names, or else where the page says its components are from */
  const from: PropRow = own
    ? ['From', fromOf(own)]
    : section.component
      ? ['From', 'The component is not found', 1]
      : ['From', doc?.from ?? ''];
  inspect({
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
  });
}

/* Adds a section that shows a component, and selects it. Dropped at a point of the page, it goes before the section
   whose lower half, or anything under it, the point is over; without a point it goes last, before the footer when the
   page ends with one. Its element has an id made of its name that no other section of the page has: what its line in
   the page's .adp names it by. */
function add(area: HTMLElement, item: Item, component: string, at?: Point): Promise<void> {
  let made = -1;
  const boxes = $$('.bk', area).map(block => block.getBoundingClientRect());
  return edit<PageDocument>(item, starter(), doc => {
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
  }).then(() =>
    added(area, '.pg', made, project.content.doc<PageDocument>(item)?.sections[made]?.name === component, section =>
      pick(area, item, section),
    ),
  );
}

export const view: Tool = (area, item) => {
  width = null;
  picked = -1;
  const doc = project.content.doc<PageDocument>(item);
  toolOffers(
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
export const shows = ['designer'] as const;
