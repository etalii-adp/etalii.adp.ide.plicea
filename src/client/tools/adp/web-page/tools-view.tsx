/* What the designer of portal pages looks like: the page as it will look, section by section.

   The frame of a section is the tool's: its box, the mark with its name and the outline under the pointer. What the
   section shows is the page's, and is in a tree of its own that hangs on an element of the box (a shadow tree), with
   the style sheet of the page: a rule of the page reaches the sections of the page and nothing of the IDE, and no rule
   of the IDE reaches a section. What is in that tree is built by tools-safe.ts, and no HTML is handed to the browser. */
import { render, type VNode } from 'preact';
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { PageDocument } from './tools-document';
import { sectionOf, sheetOf } from './tools-safe';
import { Side, type DeepReadonly } from '../../../common/tool/kit';

type Section = DeepReadonly<PageDocument['sections'][number]>;
/* the widths the page can be looked at in */
const DEVICES: readonly (readonly [width: number, name: string])[] = [
  [880, 'Desktop'],
  [620, 'Tablet'],
  [360, 'Phone'],
];

/* What a section shows, in a tree of its own with the style sheet of its page. */
const Shown = ({ html, sheet }: { html: string; sheet: CSSStyleSheet }): VNode => {
  const host = useRef<HTMLDivElement>(null);
  const built = useMemo(() => sectionOf(html), [html]);
  useLayoutEffect(() => {
    const on = host.current;
    if (!on) return;
    const tree = on.shadowRoot ?? on.attachShadow({ mode: 'open' });
    if (tree.adoptedStyleSheets[0] !== sheet) tree.adoptedStyleSheets = [sheet];
    render(built, tree);
  }, [built, sheet]);
  /* what was drawn in the tree goes with the section */
  useLayoutEffect(
    () => () => {
      const tree = host.current?.shadowRoot;
      if (tree) render(null, tree);
    },
    [],
  );
  return <div class="bx" ref={host} />;
};

/* A section of the page: its box with its name on its mark, and in it what the section shows. */
const SectionBox = ({
  section,
  sheet,
  at,
  on,
  pick,
  open,
}: {
  section: Section;
  sheet: CSSStyleSheet;
  at: number;
  on: boolean;
  pick: () => void;
  open: () => void;
}): VNode => (
  <div
    class={
      'bk' +
      (section.type === 'footer'
        ? ' b-foot'
        : section.type === 'drop'
          ? ' b-drop'
          : section.type === 'nav'
            ? ' b-nav-w'
            : '') +
      (on ? ' on' : '')
    }
    data-el={at}
    onClick={pick}
    onDblClick={open}
    title={section.component ? 'Double-click to open the component' : undefined}
  >
    <span class="bl">{section.name}</span>
    <Shown html={section.html} sheet={sheet} />
  </div>
);

/* css is the style sheet of the page; width is the width the page was set to, and none before one was chosen; picked
   is the section that was clicked, by its place */
export const Page = ({
  sections,
  css,
  width,
  picked,
  setWidth,
  pick,
  open,
}: {
  sections: readonly Section[];
  css: string;
  width: number | null;
  picked: number;
  setWidth: (width: number) => void;
  pick: (section: number) => void;
  open: (section: number) => void;
}): VNode => (
  <div class="tool">
    <Side>
      <div class="seg" id="pg-dev">
        {DEVICES.map(([deviceWidth, name]) => (
          <button
            class={deviceWidth === (width ?? DEVICES[0][0]) ? 'on' : ''}
            data-w={deviceWidth}
            onClick={() => setWidth(deviceWidth)}
          >
            {name}
          </button>
        ))}
      </div>
    </Side>
    <div class="tbody">
      <div class="pgwrap">
        <div class="pg" id="pg" style={width ? `max-width:${width}px` : undefined}>
          {sections.map((section, i) => (
            <SectionBox
              section={section}
              sheet={sheetOf(css)}
              at={i}
              on={i === picked}
              pick={() => pick(i)}
              open={() => open(i)}
            />
          ))}
        </div>
      </div>
    </div>
  </div>
);

/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
export const Thumb = () => (
    <>
      <rect x="4" y="2" width="184" height="8" rx="2" />
      <rect x="4" y="15" width="184" height="12" rx="2" />
      <rect x="4" y="32" width="56" height="8" rx="2" />
      <rect x="68" y="32" width="56" height="8" rx="2" />
      <rect x="132" y="32" width="56" height="8" rx="2" />
    </>
  );
