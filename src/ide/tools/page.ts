/* Designer: portal pages, shown as they will look. */
import { h } from 'preact';
import { $$, $maybe, draw, escapeHtml } from '../../common/dom';
import { KINDS, WORD } from '../kinds';
import { byId } from '../model';
import { inspect, openDoc } from '../open';
import { project } from '../storage';
import { offerFor, offers } from '../toolbox';
import type { Item, PageDocument, Point } from '../types';
import { Page } from './page.tsx';
import { edit, waiting, type Tool } from './shared';

type Section = PageDocument['sections'][number];
/* a page nothing was written of yet is one empty section */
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
      item,
      sections: doc?.sections ?? [EMPTY],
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

/* the item of the project a section is, where its component is one of the project's own */
const ownOf = (section: Section | undefined): Item | undefined =>
  section?.component ? byId(section.component) : undefined;

/* where a component of the project is from: its own repository at the branch or version it follows, when it is linked
   in, or else the level it is in */
const fromOf = (own: Item): string =>
  own.link
    ? `${own.link.repo.split('/').pop()!.replace('.git', '')} @ ${own.link.ref}`
    : own.parent
      ? own.parent.name + ', in this project'
      : 'This project';

/* marks a section and shows it in the Properties, as a click on it does */
function pick(area: HTMLElement, item: Item, at: number): void {
  const doc = project.content.doc<PageDocument>(item);
  const sections = doc?.sections ?? [EMPTY];
  const section = sections[at];
  if (!section) return;
  picked = at;
  paint(area, item);
  const own = ownOf(section);
  inspect({
    icon: 'puzzle',
    title: section.name,
    subtitle: 'Section on ' + item.name,
    groups: [
      [
        'Component',
        [
          ['Name', section.name],
          ['From', own ? fromOf(own) : (doc?.from ?? '')],
          ['Position', at + 1 + ' of ' + sections.length],
        ],
      ],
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
   page ends with one. */
function add(area: HTMLElement, item: Item, component: string, at?: Point): Promise<void> {
  let made = -1;
  const boxes = $$('.bk', area).map(block => block.getBoundingClientRect());
  return edit<PageDocument>(item, { sections: [], components: [], from: '' }, doc => {
    const under = at ? boxes.findIndex(box => at.y < box.top + box.height / 2) : -1;
    const last = doc.sections.length - 1;
    made = at
      ? under < 0
        ? doc.sections.length
        : Math.min(under, doc.sections.length)
      : last >= 0 && doc.sections[last].type === 'footer'
        ? last
        : doc.sections.length;
    doc.sections.splice(made, 0, {
      type: 'drop',
      name: component,
      html: `<div>${escapeHtml(component)}</div>`,
      binding: 'Static',
      refresh: 'On load',
    });
  }).then(() => {
    /* the designer may have given way to something else by now */
    if (made < 0 || !$maybe('.pg', area) || project.content.doc<PageDocument>(item)?.sections[made]?.name !== component)
      return;
    pick(area, item, made);
    $maybe(`[data-el="${made}"]`, area)?.scrollIntoView({ block: 'nearest' });
  });
}

export const pageTool: Tool = (area, item) => {
  width = null;
  picked = -1;
  const doc = project.content.doc<PageDocument>(item);
  const tool = KINDS[item.kind].tool;
  offers(
    offerFor(
      item,
      tool ? WORD[tool] : '',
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
    ),
  );
  paint(area, item);
};
