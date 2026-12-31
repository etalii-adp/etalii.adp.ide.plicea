/* What a tool's folder declares of itself to the pages, in its client/client.ts (etalii.adp spec 110, FR-022): how it
   shows, what the Properties say of it, and the language of its files. Typed, so that a mistake in its shape is a type
   error, and gathered by tools.mjs from the file alone. */
import type { KindName } from '../../platform/shapes';
import type { VNode } from 'preact';
import type { KeptView } from './contract';
import type { RunConfiguration } from './page-parts';
import type { Tool, ToolHost } from './host-shell';
import type { MenuEntry } from './popups';
import type { DocMode, Item, PropGroup, ToolSetting } from './types';
import type { Language, ToolLook } from '../../platform/client/language';
import type { REPOSITORY, ToolNamed } from '../../platform/kind';

/* A way of showing an item of another tool's kind, which a tool adds to that kind: its button
   stands right of the ways the kind's own tool shows, and the item opens in one of those all the same. */
export interface AddedWay {
  /* the name of the kind it shows items of, or REPOSITORY of src/core/platform/kind.ts, which stands for every item that is a Git repository, whatever its
     kind (Peter, 2026-12-23): the project itself, and a link to another repository */
  readonly kind: KindName | typeof REPOSITORY;
  /* its button */
  readonly way: Exclude<DocMode, 'editor'>;
  /* what draws an item of the kind shown so */
  readonly view: Tool;
  /* what the context menu of an item of the kind offers of it, beside what its own tool offers */
  readonly menu?: (item: Item, host: ToolHost) => readonly MenuEntry[];
  /* the run configurations it offers the title bar for the items of the kind it shows (those it was added to, where it
     shows only there), as All Tests of a .NET solution */
  readonly runs?: (items: readonly Item[], host: ToolHost) => readonly RunConfiguration[];
  /* where the way shows only on the items a person added its tool to (Item.tools): the tool's name as they add it, as
     .NET xUnit tests; without it the way shows on every item of the kind */
  readonly added?: string;
  /* whether a guest of a collaboration sees it as well, where it shows only on the items its tool was added to: it asks
     its service only for what guests may look at (ToolCall.looked) */
  readonly guests?: boolean;
  /* the type of the tool that adds it, as adp/code-dotnet-tests-xunit: written by the page as the tool comes, never by the
     tool */
  readonly tool?: string;
}

/* The pages of its own a tool serves, from its client/pages.ts, by their names: build.mjs writes each under
   tools/pages/<tool>/ when the pages are built, and the program serves them as the one kind of page a page of it may
   frame. Such a page runs no script that is written inline; it loads its scripts from beside it. */
export type ToolPages = Readonly<Record<string, string>>;

export interface ToolClient {
  /* what opens an item of it in the document area */
  readonly view?: Tool;
  /* the ways it shows in, in the order of their buttons: the one it opens in is the last */
  readonly shows?: ReadonlyArray<Exclude<DocMode, 'editor'>> | undefined;
  /* where it keeps one of them in its document; the tool reads its own, and nobody else reads one through this */
  // oxlint-disable-next-line typescript/no-explicit-any -- one slot holds the form of every tool's own document type, read and written both ways, so no one type fits
  readonly kept?: KeptView<any>;
  /* whether it shows its text itself, as something else than what is kept of it */
  readonly ownText?: boolean;
  /* the file of its folder that is its text, where it is kept as more files than one and its text is one of them */
  readonly textFile?: string;
  /* the small picture on the card of an item of it on a canvas, where it draws one of its own */
  readonly thumb?: () => VNode;
  /* what it shows at the right of the breadcrumbs while an item of it shows on the canvas of a level, which the page
     draws itself: the state of what its tool does for it, and its buttons, in a component as high as the breadcrumbs */
  readonly beside?: (props: { item: Item; host: ToolHost }) => VNode | null;
  /* the settings of its own, which the Settings dialog shows */
  readonly settings?: readonly ToolSetting[];
  /* what a tool without a kind is called, where it has settings of its own: its tool.ts named (ToolNamed) */
  readonly named?: ToolNamed;
  /* the group of the Properties of an item of it */
  readonly properties?: (item: Item, host: ToolHost) => PropGroup | false;
  /* what a link says of itself, asked of an item of any kind: one tool of a set says it */
  readonly linked?: (item: Item, host: ToolHost) => PropGroup | false;
  /* what the code editor highlights its files as */
  readonly language?: Language;
  /* what the files a tool without a kind serves (ToolNamed.serves) look like in the text editor, wherever that shows
     them, and whether or not the tool runs here */
  readonly look?: ToolLook;
  /* what the context menu of an item of it offers beside what every item has */
  readonly menu?: (item: Item, host: ToolHost) => readonly MenuEntry[];
  /* the ways it adds to the kinds of other tools: all a tool without a kind of its own does, and what one with a kind
     may do beside it, as the canvas of a project's structure shows on the project it is of */
  readonly adds?: readonly AddedWay[];
  /* the run configurations its items offer the run widget of the title bar: a program started, run to be debugged and
     stopped, tests run; the items are those of its kind in the project */
  readonly runs?: (items: readonly Item[], host: ToolHost) => readonly RunConfiguration[];
  /* what it does when this version of it is unloaded from a page, as when the project runs another version
     (src/core/loader/registry.ts): it lets go of what it holds beside its views, as timers, listeners of the window and
     what it keeps in memory. Its views are closed by the page. A tool that holds nothing says nothing. */
  readonly dispose?: () => void | Promise<void>;
}
