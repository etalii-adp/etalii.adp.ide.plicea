/* Designer: portal pages, shown as they will look. */
import { h } from 'preact';
import { $$, $maybe, draw, esc } from '../../common/dom';
import { K, WORD } from '../kinds';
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

/* the width the page is looked at in, once one was chosen, and the section that was clicked, by its place; a page that is drawn afresh starts without either */
let width: number | null = null;
let picked = -1;

function paint(d: HTMLElement, x: Item): void {
  const doc = project.content.doc<PageDocument>(x);
  if (doc === undefined) {
    waiting(d, x);
    return;
  }
  draw(
    d,
    h(Page, {
      key: x.id,
      item: x,
      sections: doc?.sections ?? [EMPTY],
      width,
      picked,
      setWidth: w => {
        width = w;
        paint(d, x);
      },
      pick: at => pick(d, x, at),
      open: at => {
        const own = ownOf(doc?.sections[at]);
        if (own) openDoc(own, own.children ? 'canvas' : 'editor');
      },
    }),
  );
}

/* the item of the project a section is, where its component is one of the project's own */
const ownOf = (s: Section | undefined): Item | undefined => (s?.component ? byId(s.component) : undefined);

/* where a component of the project is from: its own repository at the branch or version it follows, when it is linked in, or else the level it is in */
const fromOf = (own: Item): string =>
  own.link
    ? `${own.link.repo.split('/').pop()!.replace('.git', '')} @ ${own.link.ref}`
    : own.parent
      ? own.parent.name + ', in this project'
      : 'This project';

/* marks a section and shows it in the Properties, as a click on it does */
function pick(d: HTMLElement, x: Item, at: number): void {
  const doc = project.content.doc<PageDocument>(x);
  const bs = doc?.sections ?? [EMPTY];
  const s = bs[at];
  if (!s) return;
  picked = at;
  paint(d, x);
  const own = ownOf(s);
  inspect({
    icon: 'puzzle',
    title: s.name,
    sub: 'Section on ' + x.name,
    g: [
      [
        'Component',
        [
          ['Name', s.name],
          ['From', own ? fromOf(own) : (doc?.from ?? '')],
          ['Position', at + 1 + ' of ' + bs.length],
        ],
      ],
      [
        'Data',
        [
          ['Binding', s.binding, s.unbound ? 1 : 0],
          ['Refresh', s.refresh],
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

/* Adds a section that shows a component, and selects it. Dropped at a point of the page, it goes before the section whose lower half, or anything under it, the point is over; without a point it goes last, before the footer when the page ends with one. */
function add(d: HTMLElement, x: Item, component: string, at?: Point): Promise<void> {
  let made = -1;
  const boxes = $$('.bk', d).map(b => b.getBoundingClientRect());
  return edit<PageDocument>(x, { sections: [], components: [], from: '' }, doc => {
    const under = at ? boxes.findIndex(r => at.y < r.top + r.height / 2) : -1;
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
      html: `<div>${esc(component)}</div>`,
      binding: 'Static',
      refresh: 'On load',
    });
  }).then(() => {
    /* the designer may have given way to something else by now */
    if (made < 0 || !$maybe('.pg', d) || project.content.doc<PageDocument>(x)?.sections[made]?.name !== component)
      return;
    pick(d, x, made);
    $maybe(`[data-el="${made}"]`, d)?.scrollIntoView({ block: 'nearest' });
  });
}

export const rPage: Tool = (d, x) => {
  width = null;
  picked = -1;
  const doc = project.content.doc<PageDocument>(x);
  const tool = K[x.kind].tool;
  offers(
    offerFor(
      x,
      tool ? WORD[tool] : '',
      'the page',
      [
        {
          title: 'Components',
          entries: (doc?.components ?? []).map(k => ({ id: k, label: k, icon: 'puzzle', colour: 'purple' })),
        },
      ],
      (entry, at) => add(d, x, entry, at),
    ),
  );
  paint(d, x);
};
