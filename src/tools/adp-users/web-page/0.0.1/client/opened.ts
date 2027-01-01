import type { RefObject } from 'preact';
import { type VNode, h } from 'preact';
import { known, sectionIdOf, type PageDocument } from '../document';
import { newExampleFile } from '../disk/starter';
import {
  $$,
  $maybe,
  reveal,
  draw,
  escapeHtml,
  perView,
  type DeepReadonly,
  type Item,
  type Point,
  type PropRow,
  type PropSheet,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import { useRef } from 'preact/hooks';
import { useMemo } from 'preact/hooks';
import { safeHtml } from '../../../../../core/client/portal/tool/kit';
import { useLayoutEffect } from 'preact/hooks';
import { render } from 'preact';
import { nonEmpty, nth, present } from '../../../../../core/platform/present';

/* What a tool does once it added something at a place of its document: it picks it and scrolls to it. The tool may have
   given way to something else by then (shows is what it draws itself in), and the document may have gone on (there says
   whether the place still holds what was added); then nothing is done. */
function added(area: HTMLElement, shows: string, made: number, there: boolean, pick: (made: number) => void): void {
  if (made < 0 || !$maybe(shows, area) || !there) {
    return;
  }
  pick(made);
  reveal(area, `[data-el="${made}"]`);
}

type Section = PageDocument['sections'][number];

/* a page without a section is one empty section */
const EMPTY: Section = {
  type: 'drop',
  name: 'Empty section',
  html: '<div>Drag a component here.</div>',
  binding: 'Static',
  refresh: 'On load',
};

/* in each view: the page that shows, the width it is looked at in, once one was chosen, the section that was clicked,
   by its place, and the sheet the Properties were given for it; another page starts without them */
const views = perView(() => ({
  showing: '',
  width: null as number | null,
  picked: -1,
  shown: null as PropSheet | null,
}));

/* True where a page has no document to draw: its files cannot be read as one page, and it says why. No page is drawn
   of a part of it, nor the empty page of one nothing was written of yet (spec 099, FR-017). */
const unreadPage = (host: ToolHost, item: Item, doc: DeepReadonly<PageDocument> | null): boolean =>
  host.shell.unread(item, doc) || (doc === null && !!host.hierarchy.state(item)?.notText);

/* draws the designer of a page, or that its document is on its way */
function paint(host: ToolHost, area: HTMLElement, item: Item): void {
  const doc = host.hierarchy.doc<PageDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  if (unreadPage(host, item, doc)) {
    host.shell.unreadable(area, item);
    return;
  }
  draw(
    area,
    h(Page, {
      key: item.id,
      sections: sectionsOf(doc),
      /* a page nothing was written of yet looks as a new one does */
      css: doc?.css ?? newExampleFile().css,
      width: views(area).width,
      picked: views(area).picked,
      setWidth: chosen => {
        views(area).width = chosen;
        paint(host, area, item);
      },
      pick: at => {
        pick(host, area, item, at);
      },
      open: at => {
        const own = ownOf(host, doc?.sections[at]);
        if (own) {
          host.shell.openDoc(own, own.children ? 'canvas' : 'editor');
        }
      },
    }),
  );
}

/* the sections a page shows */
const sectionsOf = (doc: DeepReadonly<PageDocument> | null): ReadonlyArray<DeepReadonly<Section>> =>
  doc?.sections.length ? doc.sections : [EMPTY];

/* the item of the project a section is, where its component is one of the project's own */
const ownOf = (host: ToolHost, section: DeepReadonly<Section> | undefined): Item | undefined =>
  section?.component ? host.hierarchy.byId(section.component) : undefined;

/* where a component of the project is from: the folder or the repository it is linked in from, at the branch or
   version it follows, or else the level it is in */
const fromOf = (own: Item): string =>
  own.link
    ? `${present((nonEmpty(own.link.root) ?? own.link.repo).split('/').pop(), 'the name of the linked project').replace('.git', '')}${own.link.ref && ` @ ${own.link.ref}`}`
    : own.parent
      ? own.parent.name + ', in this project'
      : 'This project';

/* what the Properties show of the section at a place, as the page is now; nothing where the page has no such section
   or cannot be read */
function sheetOf(host: ToolHost, item: Item, at: number): PropSheet | null {
  const doc = host.hierarchy.doc<PageDocument>(item);
  if (doc === undefined || unreadPage(host, item, doc)) {
    return null;
  }
  const sections = sectionsOf(doc);
  const section = sections[at];
  if (!section) {
    return null;
  }
  const own = ownOf(host, section);
  const place: PropRow = ['Position', at + 1 + ' of ' + sections.length];
  /* of a section nothing is known of beside its HTML: its name and its place */
  if (!known(section)) {
    return {
      icon: 'puzzle',
      title: section.name,
      subtitle: 'Section on ' + item.name,
      groups: [['Component', [['Name', section.name], place]]],
    };
  }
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
function pick(host: ToolHost, area: HTMLElement, item: Item, at: number): void {
  const sheet = sheetOf(host, item, at);
  if (!sheet) {
    return;
  }
  const state = views(area);
  state.picked = at;
  state.shown = sheet;
  paint(host, area, item);
  host.properties.inspect(sheet, () =>
    state.showing === item.id && state.picked === at ? sheetOf(host, item, at) : null,
  );
}

/* Adds a section that shows a component, and selects it. Dropped at a point of the page, it goes before the section
   whose lower half, or anything under it, the point is over; without a point it goes last, before the footer when the
   page ends with one. Its element has an id made of its name that no other section of the page has: what its line in
   the page's .adp names it by. */
function add(host: ToolHost, area: HTMLElement, item: Item, component: string, at?: Point): Promise<void> {
  let made = -1;
  const boxes = $$('.bk', area).map(block => block.getBoundingClientRect());
  return host.shell
    .edit<PageDocument>(item, newExampleFile(), doc => {
      const under = at ? boxes.findIndex(box => at.y < box.top + box.height / 2) : -1;
      const last = doc.sections.length - 1;
      made = at
        ? under < 0
          ? doc.sections.length
          : Math.min(under, doc.sections.length)
        : last >= 0 && nth(doc.sections, last).type === 'footer'
          ? last
          : doc.sections.length;
      const id = sectionIdOf(doc);
      doc.sections.splice(made, 0, {
        id,
        type: 'drop',
        name: component,
        html: `<section id="${id}"><div>${escapeHtml(component)}</div></section>`,
        binding: 'Static',
        refresh: 'On load',
      });
    })
    .then(() => {
      added(area, '.pg', made, host.hierarchy.doc<PageDocument>(item)?.sections[made]?.name === component, section => {
        pick(host, area, item, section);
      });
    });
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
/* the template's component, which draws the page */
type PageView = (props: {
  sections: readonly ShownSection[];
  css: string;
  width: number | null;
  picked: number;
  setWidth: (width: number) => void;
  pick: (section: number) => void;
  open: (section: number) => void;
}) => VNode;

/* handed in by the template through viewWith, before anything is drawn */
let Page: PageView;

export const viewWith = (handed: { Page: PageView }): Tool => {
  Page = handed.Page;
  return (area, item, host) => {
    /* The same page drawn again, as when it follows its files, keeps its width, and its marked section for as long as
     the Properties show it; a section that is gone by then is no longer marked. */
    const state = views(area);
    if (state.showing !== item.id) {
      state.width = null;
    }
    if (
      state.showing !== item.id ||
      !state.shown ||
      host.properties.inspected() !== state.shown ||
      !sheetOf(host, item, state.picked)
    ) {
      if (state.showing === item.id) {
        host.properties.uninspect(state.shown);
      }
      state.picked = -1;
      state.shown = null;
    }
    state.showing = item.id;
    const doc = host.hierarchy.doc<PageDocument>(item);
    host.toolbox.offers(
      item,
      'the page',
      [
        {
          title: 'Components',
          entries: (doc?.components ?? []).map(component => ({
            id: component,
            label: component,
            icon: 'puzzle',
            color: 'purple',
          })),
        },
      ],
      (entry, at) => add(host, area, item, entry, at),
    );
    paint(host, area, item);
  };
};

export type ShownSection = DeepReadonly<PageDocument['sections'][number]>;

/* what Shown shows and what its events do, worked out before it is drawn */
export function useShown({ html, sheet }: { html: string; sheet: CSSStyleSheet }): {
  host: RefObject<HTMLDivElement | null>;
} {
  const host = useRef<HTMLDivElement>(null);
  const built = useMemo(() => safeHtml(html), [html]);
  useLayoutEffect(() => {
    const on = host.current;
    if (!on) {
      return;
    }
    const tree = on.shadowRoot ?? on.attachShadow({ mode: 'open' });
    if (tree.adoptedStyleSheets[0] !== sheet) {
      tree.adoptedStyleSheets = [sheet];
    }
    render(built, tree);
  }, [built, sheet]);
  /* what was drawn in the tree goes with the section */
  useLayoutEffect(
    () => () => {
      const tree = host.current?.shadowRoot;
      if (tree) {
        render(null, tree);
      }
    },
    [],
  );
  return { host };
}
