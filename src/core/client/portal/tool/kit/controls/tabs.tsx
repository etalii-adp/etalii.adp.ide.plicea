/* The tabs of Plicea: one look and one behaviour for every row of tabs there is, the open documents' over the document
   area and every row of tabs a tool, a tool window or a dialog draws (Peter, 2026-12-13: "take the documents header
   variant, centralize its style and looks and apply it everywhere"). A tab is muted until it is the one chosen, which
   takes the colour of the text and the accent's line under it; a row of them has the IDE's line under it, unless it
   stands in a bar that has that line already. The look is portal/css/tabs.css, and nothing else styles a tab:
   test/unit/tabs.test.ts refuses a role="tab" or a role="tablist" written anywhere but here, and a style sheet other
   than tabs.css that names a tab. A new row of tabs is a TabStrip of Tabs. */
import type { ButtonHTMLAttributes, ComponentChildren, TargetedMouseEvent, VNode } from 'preact';
import { ico } from '../../../symbols';
import { keyed, listKeyed, useOverflow, type HiddenTab } from './tabs';

/* the list of the tabs of a row that are hidden, under its arrow, in the look of a menu: each tab with its name, the
   one chosen in bold; the icon of its tab is put in its lead (tabs.ts). Up and Down move along it, Escape closes it. */
const HiddenTabs = ({ tabs, close }: { tabs: readonly HiddenTab[]; close: () => void }): VNode => (
  <div
    class="menu hidden-tabs"
    role="menu"
    tabIndex={-1}
    aria-label="Hidden tabs"
    onKeyDown={event => {
      listKeyed(event, close);
    }}
  >
    {tabs.map(hidden => (
      <button type="button" class={'mi' + (hidden.on ? ' on' : '')} role="menuitem" onClick={hidden.pick}>
        <span class="lead" />
        <span>{hidden.name}</span>
      </button>
    ))}
  </div>
);

/* a row of tabs; `inline` where it stands in a bar that has the line under it already (the document area's tabs, a
   toolbar of a tool, the row of the breadcrumbs), and is then as high as that bar. Where its tabs do not fit, the
   arrow at its end lists those that are hidden, as IntelliJ's and Rider's rows of editor tabs do. */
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
  id?: string | undefined;
  class?: string;
  children: ComponentChildren;
}): VNode => {
  const { strip, over, press, key } = useOverflow(HiddenTabs);
  return (
    <div
      ref={strip}
      class={'tabs' + (inline ? ' inline' : '') + (over ? ' over' : '') + (more ? ' ' + more : '')}
      id={id}
      role="tablist"
      aria-label={label}
    >
      {children}
      {over ? (
        <button
          type="button"
          class="tabs-more"
          title="Show Hidden Tabs"
          aria-label="Show Hidden Tabs"
          tabIndex={-1}
          onPointerDown={press}
          onClick={key}
        >
          {ico('dropdown')}
        </button>
      ) : null}
    </div>
  );
};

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
    aria-keyshortcuts={close ? 'Delete' : undefined}
    tabIndex={on ? 0 : -1}
    onClick={event => {
      choose(event);
    }}
    onKeyDown={event => {
      keyed(event, close);
    }}
  >
    {children}
    {close ? (
      <span
        class="x"
        id={closeId}
        title={closes}
        aria-hidden="true"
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
