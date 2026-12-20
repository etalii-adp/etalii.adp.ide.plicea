/* What a page reads of the tools of one of its sources (page-tools.ts: PAGE_TOOLS, ADMIN_TOOLS, BASE_TOOLS), as the
   portal asks it (src/core/client/common/ide/portal.ts): the views of each kind and the ways it shows in, the groups of
   its properties, what a link says of itself, the languages of the files, and what brings the tools of kinds. A source
   says its tools from their packages, so nothing here names a tool. */
import type { VNode } from 'preact';
import type { Item, PropGroup, Tool, ToolHost } from '../../client/common/tool/kit';
import type { PageTools } from './page-tools';
import type { ToolClient } from '../../platform/client/statement';

/* what draws the items of each kind of a source, and what its tools add to the kinds of others */
export function viewsOf(tools: PageTools) {
  const shown = tools.shown;
  const of = (kind: string): ToolClient | undefined => shown.of(kind);
  /* the ways the tools without a kind add to the kinds of others, of kinds that have a tool here, as far as they came */
  const addedTo = (kind: string) =>
    shown.shown.has(kind) ? shown.adding.flatMap(tool => tool.adds ?? []).filter(added => added.kind === kind) : [];
  return {
    /* the view of a kind; a kind that opens in no tool has none */
    viewOf: (kind: string): Tool | undefined => of(kind)?.view,
    /* the ways a kind shows in, in the order of their buttons: its tool's, and right of them those others add to it */
    showsOf: (kind: string): NonNullable<ToolClient['shows']> => {
      const own = of(kind)?.shows ?? [];
      const added = addedTo(kind)
        .map(one => one.way)
        .filter(way => !own.includes(way));
      return added.length ? [...own, ...added] : own;
    },
    /* what draws a way another tool adds to a kind, where it is one */
    addedOf: (kind: string, way: string): Tool | undefined =>
      of(kind)?.shows?.includes(way as never) ? undefined : addedTo(kind).find(one => one.way === way)?.view,
    /* where a kind keeps one of them in its document, if it does */
    keptOf: (kind: string): ToolClient['kept'] => of(kind)?.kept,
    /* whether the tool of a kind shows its text itself */
    ownTextOf: (kind: string): boolean => !!of(kind)?.ownText,
    /* the file of its folder that the text of a kind is, where its tool names one */
    textFileOf: (kind: string): string | undefined => of(kind)?.textFile,
    /* the small picture of a kind's tool on the card of an item on a canvas, where the tool draws one */
    thumbOf: (kind: string): (() => VNode) | undefined => of(kind)?.thumb,
    /* the settings the tool of a kind has of its own, where it has any */
    settingsOf: (kind: string): NonNullable<ToolClient['settings']> => of(kind)?.settings ?? [],
    /* the tools without a kind that have settings of their own, as far as they came */
    namedTools: () =>
      shown.adding.flatMap(tool =>
        tool.named && tool.settings?.length
          ? [{ name: tool.named.name, label: tool.named.label, settings: tool.settings }]
          : [],
      ),
    /* the run configurations the items of a kind offer the title bar, where its tool offers any */
    runsOf: (kind: string): ToolClient['runs'] => of(kind)?.runs,
    /* what the context menu of an item of a kind offers beside what every item has */
    menuOf: (kind: string): NonNullable<ToolClient['menu']> => {
      const menus = [of(kind)?.menu, ...addedTo(kind).map(one => one.menu)].flatMap(menu => (menu ? [menu] : []));
      return (item, host) => menus.flatMap(menu => menu(item, host));
    },
  };
}

/* the groups of the properties of an item, as the tools of a source say them */
export function propertiesOf(tools: PageTools) {
  return {
    /* what a link says of itself, once the tool that says it came; it shows as the element it leads to, so it is asked
       of an item of any kind */
    linkedOf: (item: Item, host: ToolHost): PropGroup | false =>
      tools.linked[0] ? tools.linked[0](item, host) : false,
    /* the group of an item that is of its kind alone, where its tool has one */
    propertiesOf: (item: Item, host: ToolHost): PropGroup | false =>
      tools.shown.of(item.kind)?.properties?.(item, host) ?? false,
  };
}

/* what brings the tools of kinds of a source, and says when one came that was asked for */
export const loadKindsOf =
  (tools: PageTools) =>
  (kinds: Iterable<string>): Promise<boolean> =>
    tools.shown.want(kinds);
export const onToolArrivedOf =
  (tools: PageTools) =>
  (listener: () => void): void =>
    tools.shown.onArrived(listener);
/* the languages of a source are there once it said its tools; nothing is to be awaited for them */
export const languagesReady = (): Promise<void> | undefined => undefined;
