/* What a tool's folder declares of itself to the pages, in its client/tool.ts (etalii.adp spec 110, FR-022): how it
   shows, what the Properties say of it, and the language of its files. Typed, so that a mistake in its shape is a type
   error, and gathered by tools.mjs from the file alone. */
import type { VNode } from 'preact';
import type {
  DocMode,
  Item,
  KeptView,
  MenuEntry,
  PropGroup,
  Tool,
  ToolHost,
  ToolSetting,
} from '../../core/client/common/tool/kit';
import type { Language } from './language';

export interface ToolClient {
  /* what opens an item of it in the document area */
  readonly view?: Tool;
  /* the ways it shows in, in the order of their buttons: the one it opens in is the last */
  readonly shows?: readonly Exclude<DocMode, 'editor'>[];
  /* where it keeps one of them in its document; the tool reads its own, and nobody else reads one through this */
  readonly kept?: KeptView<any>;
  /* whether it shows its text itself, as something else than what is kept of it */
  readonly ownText?: boolean;
  /* the file of its folder that is its text, where it is kept as more files than one and its text is one of them */
  readonly textFile?: string;
  /* the small picture on the card of an item of it on a canvas, where it draws one of its own */
  readonly thumb?: () => VNode;
  /* the settings of its own, which the Settings dialog shows */
  readonly settings?: readonly ToolSetting[];
  /* the group of the Properties of an item of it */
  readonly properties?: (item: Item, host: ToolHost) => PropGroup | false;
  /* what a link says of itself, asked of an item of any kind: one tool of a set says it */
  readonly linked?: (item: Item, host: ToolHost) => PropGroup | false;
  /* what the code editor highlights its files as */
  readonly language?: Language;
  /* what the context menu of an item of it offers beside what every item has */
  readonly menu?: (item: Item, host: ToolHost) => readonly MenuEntry[];
}
