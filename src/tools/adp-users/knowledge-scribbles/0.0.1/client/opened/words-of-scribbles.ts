/* The words Scribbles says of its shapes, looks and ends, and what a change is called. */
import type { DeepReadonly, Item, ToolHost } from '../../../../../../core/client/common/tool/kit';
import type {
  ScribblesAlign,
  ScribblesDash,
  ScribblesDocument,
  ScribblesFont,
  ScribblesLineEnd,
  ScribblesObject,
  ScribblesRoute,
  ScribblesWeight,
} from '../../document';
import { nth } from '../../../../../../core/platform/present';

/* every place the browser has for a pointer since the last one it told, where the browser tells them */
export const coalescedOf = (event: PointerEvent): PointerEvent[] =>
  'getCoalescedEvents' in event ? event.getCoalescedEvents() : [];

/* what the history calls what is done to a drawing: a stroke and a line that are drawn, and what is done to a
   selection, with what the selection is */
export const DRAWN = 'Draw stroke';

export const JOINED = 'Draw line';

export const ERASED = 'Erase';

export const SHAPED = 'Add shape';

export const LABELLED = 'Add label';

export const MEMOED = 'Add memo';

export const LOOKED = 'Change';

export const DEEDS: Record<Deed, string> = {
  move: 'Move',
  scale: 'Scale',
  turn: 'Turn',
  reconnect: 'Reconnect',
  bend: 'Bend',
};

/* what an object is called */
export const kindOf = (object: DeepReadonly<ScribblesObject>): string =>
  object.type === 'text' ? (object.form === 'memo' ? 'memo' : 'label') : object.type;

/* the objects of a document that are named, in its order */
export const namedIn = (
  doc: DeepReadonly<ScribblesDocument> | null | undefined,
  ids: readonly string[],
): Array<DeepReadonly<ScribblesObject>> => {
  const has = new Set(ids);
  return (doc?.objects ?? []).filter(object => has.has(object.id));
};

/* what is selected as the history and the Properties call it: one object by what it is, several by how many */
export const called = (objects: ReadonlyArray<DeepReadonly<ScribblesObject>>): string =>
  objects.length === 1 ? kindOf(nth(objects, 0)) : `${objects.length} objects`;

/* the selection as the document area keeps it, in the one text it has for what is marked, and back */

export const DASH_NAMES: Record<ScribblesDash, string> = {
  solid: 'Solid',
  dashed: 'Dashed',
  dotted: 'Dotted',
  'dash-dot': 'Dash-dot',
};

export const named = (word: string): string => nth(word, 0).toUpperCase() + word.slice(1);

/* what a route and what is drawn at an end of a line are called */
export const ROUTE_NAMES: Record<ScribblesRoute, string> = {
  straight: 'Straight',
  curve: 'Curve',
  angled: 'Angled',
  rounded: 'Rounded',
};

/* what the fonts, the weights and the alignments of a text are called */
export const FONT_NAMES: Record<ScribblesFont, string> = {
  sans: 'Sans',
  serif: 'Serif',
  mono: 'Monospace',
  hand: 'Handwritten',
  rounded: 'Rounded',
};

export const WEIGHT_NAMES: Record<ScribblesWeight, string> = {
  light: 'Light',
  normal: 'Normal',
  semibold: 'Semibold',
  bold: 'Bold',
};

export const ALIGN_NAMES: Record<ScribblesAlign, string> = { left: 'Left', centre: 'Centre', right: 'Right' };

/* what a line that is selected alone says of its ends, by how many of them are on a shape */
export const ATTACHED = ['Loose at both ends', 'On a shape at one end', 'Between two anchor points'] as const;

export const END_NAMES: Record<ScribblesLineEnd, string> = {
  none: 'None',
  arrow: 'Arrow',
  'open-arrow': 'Open arrow',
  triangle: 'Triangle',
  dot: 'Dot',
  diamond: 'Diamond',
  bar: 'Bar',
};

/* Writes a drawing as one command: by makes it from the document as it is when its turn comes, and a drawing that is
   the one it was given is not written. The document area shows the document as it is afterwards. Answers whether it
   was written. */
export const written = (
  host: ToolHost,
  item: Item,
  label: string,
  by: (doc: ScribblesDocument) => ScribblesDocument,
): Promise<boolean> =>
  host.shell
    .editSeveral(() => {
      const held = host.hierarchy.doc<ScribblesDocument>(item);
      if (held === undefined) {
        return undefined;
      }
      const doc = (held ?? { objects: [] }) as ScribblesDocument;
      const next = by(doc);
      return next === doc ? undefined : [{ item, doc: next }];
    }, label)
    .then(done => {
      host.shell.redraw();
      return done;
    });

/* what is done to what is selected on the surface, as the history names it */
export type Deed = 'move' | 'scale' | 'turn' | 'reconnect' | 'bend';
