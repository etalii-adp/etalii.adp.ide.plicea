/* What a page reads of the tools of one of its sources (page-tools.ts: PAGE_TOOLS, ADMIN_TOOLS, BASE_TOOLS), as the
   portal asks it (src/core/client/portal/ide/window/portal.ts): the views of each kind and the ways it shows in, the groups of
   its properties, what a link says of itself, the languages of the files, and what brings the tools of kinds. A source
   says its tools from their packages, so nothing here names a tool. */
import type { KindName } from '../../platform/shapes';
import type { KeptView } from '../../client/contract/contract';
import type { RunConfiguration, ServedLook } from '../../client/contract/page-parts';
import type { ToolSetting } from '../../client/contract/types';
import type { MenuEntry } from '../../client/contract/popups';
import type { VNode } from 'preact';
import type { Tool, ToolHost } from '../../client/contract/host-shell';
import type { Item, PropGroup } from '../../client/contract/types';
import type { PageTools } from './page-tools';
import type { AddedWay, ToolClient } from '../../client/contract/statement';
import { REPOSITORY } from '../../platform/kind';
import { present } from '../../platform/present';

/* whether an item is a Git repository: the project, whose root it is, or a link, which leads to one */
const isRepository = (item: Item): boolean => !item.pseudo && (!item.parent || !!item.link);

/* what viewsOf gives */
export interface ViewsOfMade {
  looks: () => ServedLook[];
  viewOf: (kind: KindName) => Tool | undefined;
  showsOf: (
    kind: KindName,
    item?: Item,
  ) => ReadonlyArray<
    | 'canvas'
    | 'diagram'
    | 'table'
    | 'form'
    | 'map'
    | 'graph'
    | 'designer'
    | 'rich'
    | 'text'
    | 'mapping'
    | 'document'
    | 'ring'
    | 'visualize'
    | 'visualization'
    | 'tests'
    | 'analysis'
    | 'structure'
    | 'history'
    | 'dependencies'
    | 'compare'
    | 'resolve'
  >;
  addedOf: (kind: KindName, way: string, item?: Item) => Tool | undefined;
  addedByOf: (kind: KindName, way: string, item?: Item) => string | undefined;
  addableTo: (item: Item) => Array<{ tool: string; label: string }>;
  // oxlint-disable-next-line typescript/no-explicit-any -- a view keeps a document of its own tool's type, which no one type of the page names
  keptOf: (kind: KindName) => KeptView<any> | undefined;
  ownTextOf: (kind: KindName) => boolean;
  textFileOf: (kind: KindName) => string | undefined;
  thumbOf: (kind: KindName) => (() => VNode) | undefined;
  besideOf: (kind: KindName) => ((props: { item: Item; host: ToolHost }) => VNode | null) | undefined;
  settingsOf: (kind: KindName) => readonly ToolSetting[];
  namedTools: () => Array<{ tool?: string; name: string; label: string; settings: readonly ToolSetting[] }>;
  servingTools: (off?: boolean) => Array<{ tool: string; name: string; label: string; serves: readonly string[] }>;
  runsOf: (kind: KindName) => ((items: readonly Item[], host: ToolHost) => readonly RunConfiguration[]) | undefined;
  runsAddedTo: () => readonly KindName[];
  menuOf: (kind: KindName) => (item: Item, host: ToolHost) => readonly MenuEntry[];
}

/* What draws the items of each kind of a source, and what its tools add to the kinds of others. In the shared view of a
   collaboration (guest), of the ways a person adds to an item the ones that say guests see them alone. */
export function viewsOf(tools: PageTools, guest = false): ViewsOfMade {
  const shown = tools.shown;
  const of = (kind: KindName): ToolClient | undefined => shown.of(kind);
  /* the ways the tools without a kind add, as far as they came */
  const adds = (): readonly AddedWay[] =>
    shown.addingNow().flatMap(tool => (tool.adds ?? []).filter(added => !guest || !added.added || added.guests));
  /* those to a kind, of kinds that have a tool here or that the page draws itself (a group, an area); and to an item
     that is a repository, those to every repository. A guest is not told which items are repositories; the host's page
     adds them to no other. */
  const addedToKind = (kind: KindName, item?: Item): readonly AddedWay[] => {
    const here = shown.shown.has(kind) || shown.ownless(kind);
    return adds().filter(added =>
      added.kind === REPOSITORY ? !!item && (guest || isRepository(item)) : here && added.kind === kind,
    );
  };
  /* of those, the ones an item shows: a way that shows only where its tool was added, where it was added to the item */
  const addedTo = (kind: KindName, item?: Item) =>
    addedToKind(kind, item).filter(
      added => !added.added || (!!item && !!added.tool && !!item.tools?.includes(added.tool)),
    );
  return {
    /* the view of a kind; a kind that opens in no tool has none */
    viewOf: (kind: KindName): Tool | undefined => of(kind)?.view,
    /* the ways a kind shows in, in the order of their buttons: its tool's, and right of them those others add to it */
    showsOf: (kind: KindName, item?: Item): NonNullable<ToolClient['shows']> => {
      const own = of(kind)?.shows ?? [];
      const added = addedTo(kind, item)
        .map(one => one.way)
        .filter(way => !own.includes(way));
      return added.length ? [...own, ...added] : own;
    },
    /* what draws a way another tool adds to a kind, where it is one */
    addedOf: (kind: KindName, way: string, item?: Item): Tool | undefined =>
      of(kind)?.shows?.includes(way as never) ? undefined : addedTo(kind, item).find(one => one.way === way)?.view,
    /* the folder of the tool that adds a way to a kind, where another tool adds it */
    addedByOf: (kind: KindName, way: string, item?: Item): string | undefined =>
      of(kind)?.shows?.includes(way as never)
        ? undefined
        : addedTo(kind, item)
            .find(one => one.way === way)
            ?.tool?.replace(/^adp\//, ''),
    /* the tools a person can add to an item: those whose ways show only where they were added, to its kind */
    addableTo: (item: Item): Array<{ tool: string; label: string }> => [
      ...new Map(
        addedToKind(item.kind, item).flatMap(added =>
          added.added && added.tool ? [[added.tool, { tool: added.tool, label: added.added }] as const] : [],
        ),
      ).values(),
    ],
    /* where a kind keeps one of them in its document, if it does */
    keptOf: (kind: KindName): ToolClient['kept'] => of(kind)?.kept,
    /* whether the tool of a kind shows its text itself */
    ownTextOf: (kind: KindName): boolean => !!of(kind)?.ownText,
    /* the file of its folder that the text of a kind is, where its tool names one */
    textFileOf: (kind: KindName): string | undefined => of(kind)?.textFile,
    /* the small picture of a kind's tool on the card of an item on a canvas, where the tool draws one */
    thumbOf: (kind: KindName): (() => VNode) | undefined => of(kind)?.thumb,
    /* what a kind's tool shows beside the breadcrumbs over the canvas of an item of it, where it shows anything */
    besideOf: (kind: KindName): ToolClient['beside'] => of(kind)?.beside,
    /* the settings the tool of a kind has of its own, where it has any */
    settingsOf: (kind: KindName): NonNullable<ToolClient['settings']> => of(kind)?.settings ?? [],
    /* the tools without a kind that have settings of their own, as far as they came */
    namedTools: () =>
      shown.adding.flatMap(tool =>
        tool.named && tool.settings?.length
          ? [
              {
                name: tool.named.name,
                label: tool.named.label,
                settings: tool.settings,
                ...(shown.adderOf.has(tool)
                  ? { tool: present(shown.adderOf.get(tool), 'shown.adderOf.get(tool)') }
                  : {}),
              },
            ]
          : [],
      ),
    /* the tools without a kind that serve files by their endings, as far as they came; with `off`, those of them the
       project runs none of */
    servingTools: (off = false) =>
      (off ? shown.addingOff() : shown.addingNow()).flatMap(tool => {
        const by = shown.adderOf.get(tool);
        return tool.named?.serves?.length && by
          ? [{ tool: `adp/${by}`, name: tool.named.name, label: tool.named.label, serves: tool.named.serves }]
          : [];
      }),
    /* what the files of the tools without a kind look like, as far as those tools came: in the version the project runs
       of each, and of those it runs none of as well, since a text shows whether or not its tool runs */
    looks: () =>
      [...shown.addingNow(), ...shown.addingOff()].flatMap(({ named, look }) =>
        named?.serves?.length && look ? [{ name: named.name, serves: named.serves, look }] : [],
      ),
    /* the run configurations the items of a kind offer the title bar, where its tool offers any */
    runsOf: (kind: KindName): ToolClient['runs'] => {
      const own = of(kind)?.runs;
      const added = addedToKind(kind).filter(one => one.runs);
      if (!added.length) {
        return own;
      }
      return (items, host) => [
        ...(own ? own(items, host) : []),
        ...added.flatMap(one =>
          present(one.runs, 'one.runs')(
            items.filter(item => !one.added || (!!one.tool && !!item.tools?.includes(one.tool))),
            host,
          ),
        ),
      ];
    },
    /* the kinds the tools without a kind offer run configurations for */
    runsAddedTo: (): readonly KindName[] => [
      ...new Set(
        shown
          .addingNow()
          .flatMap(tool => (tool.adds ?? []).flatMap(one => (one.runs && one.kind !== REPOSITORY ? [one.kind] : []))),
      ),
    ],
    /* what the context menu of an item of a kind offers beside what every item has */
    menuOf: (kind: KindName): NonNullable<ToolClient['menu']> => {
      const own = of(kind)?.menu;
      return (item, host) =>
        [own, ...addedTo(kind, item).map(one => one.menu)]
          .flatMap(menu => (menu ? [menu] : []))
          .flatMap(menu => menu(item, host));
    },
  };
}

/* the groups of the properties of an item, as the tools of a source say them */
export function propertiesOf(tools: PageTools): {
  linkedOf: (item: Item, host: ToolHost) => false | PropGroup;
  propertiesOf: (item: Item, host: ToolHost) => false | PropGroup;
} {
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
  (listener: () => void): void => {
    tools.shown.onArrived(listener);
  };
/* the languages of a source are there once it said its tools; nothing is to be awaited for them */
export const languagesReady = (): Promise<void> | undefined => undefined;
