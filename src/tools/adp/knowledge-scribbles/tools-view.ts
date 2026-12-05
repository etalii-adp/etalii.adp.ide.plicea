/* Diagram: Scribbles, a surface without an edge to draw on. The ways to work on it are in the Toolbox (tools-ways.ts):
   Select and the five pens. With a pen chosen the Properties show what it draws with, and with a stroke marked what
   that stroke was drawn with; both are changed there. A stroke that is drawn and a look that is changed are each one
   command of the history. */
import { toast } from '../../../common/popups';
import { lockedWhy, unwritable } from '../../../ide/model';
import { inspect, uninspect } from '../../../ide/open';
import { repaint } from '../../../ide/repaint';
import { keep, state } from '../../../ide/state';
import { project } from '../../../ide/storage';
import { toolOffers } from '../../../ide/toolbox';
import { choice, editor, editSeveral, typed, type Tool } from '../../../ide/tools/shared';
import type { Item, PropRow, PropSheet } from '../../../ide/types';
import {
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  PALETTE,
  PENS,
  SIZES,
  type ScribblesDash,
  type ScribblesDocument,
  type ScribblesPen,
} from './tools-document';
import { colourOf } from './tools-objects.tsx';
import { addStroke, newObjectId, setLook, type Look } from './tools-operations';
import { Scribbles } from './tools-view.tsx';
import { chooseWay, chosen, isPen, lookOf, setLookOf, sized, wayIcon, wayName, WAYS } from './tools-ways';

/* what the history calls what is done to a drawing */
const DRAWN = 'Draw stroke';
const LOOKED = 'Change stroke';
const DASH_NAMES: Record<ScribblesDash, string> = {
  solid: 'Solid',
  dashed: 'Dashed',
  dotted: 'Dotted',
  'dash-dot': 'Dash-dot',
};
const named = (word: string): string => word[0].toUpperCase() + word.slice(1);

/* Writes a drawing as one command: by makes it from the document as it is when its turn comes, and a drawing that is
   the one it was given is not written. The document area shows the document as it is afterwards. Answers whether it
   was written. */
const written = (item: Item, label: string, by: (doc: ScribblesDocument) => ScribblesDocument): Promise<boolean> =>
  editSeveral(() => {
    const held = project.content.doc<ScribblesDocument>(item);
    if (held === undefined) return undefined;
    const doc = (held ?? { objects: [] }) as ScribblesDocument;
    const next = by(doc);
    return next === doc ? undefined : [{ item, doc: next }];
  }, label).then(done => {
    repaint('editor');
    return done;
  });

/* The rows a look is shown and changed with: its stroke type, its size, and its colour, as one of the palette or as a
   value. A stroke that was drawn says its pen type as well. set is told what was chosen, a key at a time. */
function lookRows(look: Required<Look>, set: (to: Look) => void, locked: boolean, pen: boolean): PropRow[] {
  const sizes = (SIZES as readonly number[]).includes(look.size) ? SIZES : [...SIZES, look.size].sort((a, b) => a - b);
  const valued = COLOUR_VALUE.test(look.colour);
  return [
    ...(pen
      ? [
          [
            'Pen type',
            choice(
              look.pen,
              PENS.map(one => [one, wayName(one)] as const),
              value => set({ pen: value as ScribblesPen }),
              locked,
            ),
          ] satisfies PropRow,
        ]
      : []),
    [
      'Stroke type',
      choice(
        look.dash,
        DASHES.map(dash => [dash, DASH_NAMES[dash]] as const),
        value => set({ dash: value as ScribblesDash }),
        locked,
      ),
    ],
    [
      'Size',
      choice(
        String(look.size),
        sizes.map(size => String(size)),
        value => set({ size: Number(value) }),
        locked,
      ),
    ],
    [
      'Colour',
      {
        swatch: look.colour,
        swatches: PALETTE.map(name => [name, named(name), colourOf(name)] as const),
        set: value => set({ colour: value }),
        lock: locked,
      },
    ],
    [
      'Colour value',
      typed(
        valued ? look.colour : '',
        value => {
          const colour = value.toLowerCase();
          if (COLOUR_VALUE.test(colour)) set({ colour });
          else {
            if (value) toast('A colour value is written as #rrggbb, as #1a7f5c.');
            repaint('properties');
          }
        },
        locked,
      ),
    ],
  ];
}

/* the sheet of the pen that is chosen, as the Properties show it while nothing is marked */
let penShown: PropSheet | null = null;
const penSheet = (): PropSheet | null => {
  const { way } = chosen;
  if (!isPen(way)) return null;
  const drawsOtherwise = (to: Look): void => {
    if (setLookOf(chosen, way, to)) repaint('editor');
    repaint('properties');
  };
  return {
    icon: wayIcon(way),
    colour: 'orange',
    title: wayName(way),
    subtitle: 'Draws next',
    groups: [['Draws with', lookRows(lookOf(chosen, way), drawsOtherwise, false, false)]],
  };
};
/* With a pen chosen on a document that is selected and can be changed, the Properties show what the pen draws with;
   otherwise they show what they showed without it. The sheet brings no tool window up: a document that is opened
   leaves the Problems, or whatever shows in the place of the Properties, where they show. */
function showPen(item: Item, locked: boolean): void {
  const sheet = locked || state.selected !== item ? null : penSheet();
  if (!sheet) {
    uninspect(penShown);
    penShown = null;
  } else if (!penShown || state.inspected !== penShown) {
    penShown = sheet;
    inspect(
      sheet,
      () => {
        const again = penSheet();
        if (again) penShown = again;
        return again;
      },
      false,
    );
  }
}

/* another way is chosen: the document area shows it, and with it the Toolbox and the Properties */
function choose(way: string): void {
  if (chooseWay(chosen, way)) repaint('editor', 'properties');
}

const tool = editor<ScribblesDocument>({
  /* where the surface of a document was left is of the window, by the id of the document: it is kept with the
     window's own state, as the view of a level is, and not in the document's file */
  View: shown =>
    Scribbles({
      ...shown,
      left: state.views[shown.item.id],
      leave: to => {
        state.views[shown.item.id] = to;
        keep();
      },
      way: chosen.way,
      look: isPen(chosen.way) ? lookOf(chosen, chosen.way) : null,
      /* the stroke has the id it was shown under, unless the document got an object of that id meanwhile */
      drew: (drawn, id) => {
        const ids = [id];
        return written(shown.item, DRAWN, doc => addStroke(doc, drawn, () => ids.pop() ?? newObjectId()));
      },
      choose,
      size: by => {
        if (isPen(chosen.way) && sized(chosen, chosen.way, by)) repaint('editor', 'properties');
      },
    }),
  empty: () => ({ objects: [] }),
  /* a stroke that is marked shows what it was drawn with, and is given another look there */
  sheet: (doc, element, { item, locked }) => {
    const stroke = doc.objects.find(object => object.id === element);
    if (stroke?.type !== 'stroke') return null;
    const look: Required<Look> = {
      pen: stroke.pen ?? DEFAULTS.pen,
      dash: stroke.dash ?? DEFAULTS.dash,
      size: stroke.size ?? DEFAULTS.size,
      colour: stroke.colour ?? DEFAULTS.colour,
    };
    return {
      icon: wayIcon(look.pen),
      colour: 'orange',
      title: 'Stroke',
      subtitle: wayName(look.pen),
      groups: [
        [
          'Drawn with',
          lookRows(look, to => void written(item, LOOKED, drawing => setLook(drawing, [element], to)), locked, true),
        ],
      ],
    };
  },
});

/* Shows a document, and says what the Toolbox and the Properties have for it: the ways to work, of which one is
   chosen, and with a pen chosen what it draws with. A document that cannot be changed offers no way, and says why. */
export const view: Tool = (area, item) => {
  const locked = lockedWhy(item) ?? unwritable(item) ?? '';
  /* before the document is drawn: with the sheet of a pen in the Properties no stroke is marked */
  showPen(item, !!locked);
  tool(area, item);
  toolOffers(item, '', [], () => undefined, locked, { groups: WAYS, chosen: chosen.way, choose });
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
