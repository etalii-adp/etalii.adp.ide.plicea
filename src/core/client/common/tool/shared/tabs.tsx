/* The tabs of Plicea: one look and one behaviour for every row of tabs there is, the open documents' over the document
   area and every row of tabs a tool, a tool window or a dialog draws (Peter, 2026-12-13: "take the documents header
   variant, centralize its style and looks and apply it everywhere"). A tab is muted until it is the one chosen, which
   takes the colour of the text and the accent's line under it; a row of them has the IDE's line under it, unless it
   stands in a bar that has that line already. The look is common/css/tabs.css, and nothing else styles a tab:
   test/unit/tabs.test.ts refuses a role="tab" or a role="tablist" written anywhere but here, and a style sheet other
   than tabs.css that names a tab. A new row of tabs is a TabStrip of Tabs. */
import type { ButtonHTMLAttributes, ComponentChildren, TargetedMouseEvent, VNode } from 'preact';
import { ico } from '../../symbols';

/* the tabs of the row a tab is in: those of its own row, not of a row inside one of them */
const rowOf = (tab: HTMLElement): HTMLElement[] => {
  const list = tab.closest('[role="tablist"]');
  return list
    ? [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter(one => one.closest('[role="tablist"]') === list)
    : [tab];
};

/* where a key moves to in a row of tabs (WAI-ARIA, tabs with automatic activation): Left and Right the tab before and
   after, round, Home and End the first and the last; any other key moves nowhere */
const KEYS: Readonly<Record<string, (at: number, of: number) => number>> = {
  ArrowLeft: (at, of) => (at - 1 + of) % of,
  ArrowRight: (at, of) => (at + 1) % of,
  Home: () => 0,
  End: (_at, of) => of - 1,
};

/* the keys of a tab: one of KEYS chooses the tab it moves to and puts the focus there, and Delete closes a tab that
   can be closed */
const keyed = (event: KeyboardEvent, close: (() => void) | undefined): void => {
  const tab = event.currentTarget as HTMLElement;
  if (event.key === 'Delete' && close) {
    event.preventDefault();
    close();
    return;
  }
  const move = KEYS[event.key];
  if (!move || event.altKey || event.ctrlKey || event.metaKey) return;
  const row = rowOf(tab);
  const next = row[move(row.indexOf(tab), row.length)];
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus();
  if (next !== tab) next.click();
};

/* a row of tabs; `inline` where it stands in a bar that has the line under it already (the document area's tabs, a
   toolbar of a tool, the row of the breadcrumbs), and is then as high as that bar */
export const TabStrip = ({
  label,
  inline,
  id,
  class: more,
  children,
}: {
  /* what the row chooses among, as a screen reader says it */
  label: string;
  inline?: boolean;
  id?: string;
  class?: string;
  children: ComponentChildren;
}): VNode => (
  <div class={'tabs' + (inline ? ' inline' : '') + (more ? ' ' + more : '')} id={id} role="tablist" aria-label={label}>
    {children}
  </div>
);

/* a tab: `on` where it is the one chosen, `choose` what a click on it does, and `close`, where it can be closed, what
   its cross and Delete do (`closes` says what that is called, `closeId` names the cross) */
export const Tab = ({
  on,
  choose,
  close,
  closes = 'Close',
  closeId,
  class: more,
  children,
  ...rest
}: {
  on: boolean;
  choose: (event: TargetedMouseEvent<HTMLButtonElement>) => void;
  close?: () => void;
  closes?: string;
  closeId?: string;
  class?: string;
  children: ComponentChildren;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'class' | 'onClick' | 'onKeyDown' | 'role' | 'type'>): VNode => (
  <button
    {...rest}
    type="button"
    role="tab"
    class={'tab' + (on ? ' on' : '') + (close ? ' closable' : '') + (more ? ' ' + more : '')}
    aria-selected={on}
    tabIndex={on ? 0 : -1}
    onClick={event => choose(event)}
    onKeyDown={event => keyed(event, close)}
  >
    {children}
    {close ? (
      <span
        class="x"
        id={closeId}
        title={closes}
        aria-label={closes}
        onClick={event => {
          event.stopPropagation();
          close();
        }}
      >
        {ico('x')}
      </span>
    ) : null}
  </button>
);

/* how many a tab holds, after its name, as the prompt queue's tabs say it: in a line as high as the name's, so the
   smaller figures stand on the name's baseline rather than in the middle of the tab (tabs.css) */
export const TabCount = ({ count }: { count: number | string }): VNode => (
  <span class="tab-count">
    <span class="tab-figures">{count}</span>
  </span>
);
