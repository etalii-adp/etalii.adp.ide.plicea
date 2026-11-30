/* What the designer of portal pages looks like: the page as it will look, section by section. */
import type { VNode } from 'preact';
import { escapeHtml } from '../../../common/dom';
import type { DeepReadonly, Item } from '../../../ide/types';
import { ToolBar } from '../../../ide/tools/shared.tsx';
import type { PageDocument } from './tools-document';

type Section = DeepReadonly<PageDocument['sections'][number]>;
/* the widths the page can be looked at in */
const DEVICES: readonly (readonly [width: number, name: string])[] = [
  [880, 'Desktop'],
  [620, 'Tablet'],
  [360, 'Phone'],
];

/* A section of the page. The storage keeps what a section shows as HTML, so the section is handed to its element as
   that, with its name before it. */
const SectionBox = ({
  section,
  at,
  on,
  pick,
  open,
}: {
  section: Section;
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
    dangerouslySetInnerHTML={{ __html: `<span class="bl">${escapeHtml(section.name)}</span>${section.html}` }}
  />
);

/* width is the width the page was set to, and none before one was chosen; picked is the section that was clicked, by
   its place */
export const Page = ({
  item,
  sections,
  width,
  picked,
  setWidth,
  pick,
  open,
}: {
  item: Item;
  sections: readonly Section[];
  width: number | null;
  picked: number;
  setWidth: (width: number) => void;
  pick: (section: number) => void;
  open: (section: number) => void;
}): VNode => (
  <div class="tool">
    <ToolBar item={item}>
      <span>{`${sections.length} sections`}</span>
      <span class="sp"></span>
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
    </ToolBar>
    <div class="tbody">
      <div class="pgwrap">
        <div class="pg" id="pg" style={width ? `max-width:${width}px` : undefined}>
          {sections.map((section, i) => (
            <SectionBox section={section} at={i} on={i === picked} pick={() => pick(i)} open={() => open(i)} />
          ))}
        </div>
      </div>
    </div>
  </div>
);
