/* The properties of how a shape, a line or a text looks. */
import { type PropRow, type ToolHost, choice, typed } from '../../../../../../core/client/portal/tool/kit';
import {
  ALIGNS,
  COLOUR_VALUE,
  DASHES,
  FONTS,
  LINE_ENDS,
  NO_FILL,
  PALETTE,
  PENS,
  ROUTES,
  SIZES,
  type ScribblesAlign,
  type ScribblesDash,
  type ScribblesFont,
  type ScribblesLineEnd,
  type ScribblesPen,
  type ScribblesRoute,
  type ScribblesWeight,
  TEXT_SIZES,
  WEIGHTS,
} from '../../document';
import type { SharedLook } from '../../format/operations/looks-and-lines';
import type { Look } from '../../format/operations/shapes';
import { wayName } from '../ways';
import { ALIGN_NAMES, DASH_NAMES, END_NAMES, FONT_NAMES, ROUTE_NAMES, WEIGHT_NAMES, named } from './words-of-scribbles';
import { colourOf } from '../objects/letters';

/* a colour that is typed as its value: told where it is one, and said how one is written where it is not */
const valued = (host: ToolHost, value: string, set: (colour: string) => void): void => {
  const colour = value.toLowerCase();
  if (COLOUR_VALUE.test(colour)) {
    set(colour);
  } else {
    if (value) {
      host.shell.toast('A colour value is written as #rrggbb, as #1a7f5c.');
    }
    host.shell.redraw({ view: false, sheet: true });
  }
};

/* what no fill is shown as among the colours of a fill: a square with a line through it */
const NO_FILL_SHOWN =
  'linear-gradient(to top right, transparent calc(50% - 1px), var(--red) calc(50% - 1px), var(--red) calc(50% + 1px), transparent calc(50% + 1px))';

/* The rows a look is shown and changed with: its pen type, its stroke type, its size, its colour, as one of the
   palette or as a value, the fill of a shape and the background of a memo, which is one of them or none, and of a
   text its font, the size of its letters, its weight, whether it is italic, its alignment and, where it is the text
   of a shape or a line, its colour; of these the ones that what is shown has (has). What several objects do not have
   the same has no value in look, and its row says that they differ. set is told what was chosen, a key at a time.
   Where everything that is shown is a text, what it is filled with is called its background. */
export function lookRows(
  host: ToolHost,
  { has, look }: SharedLook,
  set: (to: Look) => void,
  locked: boolean,
  background = false,
): PropRow[] {
  const fill = background ? 'Background' : 'Fill';
  const differs = (key: keyof Look): boolean => look[key] === undefined;
  const sizes =
    look.size === undefined || (SIZES as readonly number[]).includes(look.size)
      ? SIZES
      : [...SIZES, look.size].sort((a, b) => a - b);
  const textSizes =
    look.textSize === undefined || (TEXT_SIZES as readonly number[]).includes(look.textSize)
      ? TEXT_SIZES
      : [...TEXT_SIZES, look.textSize].sort((a, b) => a - b);
  const rows: Record<keyof Look, () => PropRow[]> = {
    pen: () => [
      [
        'Pen type',
        {
          ...choice(
            look.pen ?? '',
            PENS.map(one => [one, wayName(one)] as const),
            value => {
              set({ pen: value as ScribblesPen });
            },
            locked,
          ),
          differs: differs('pen'),
        },
      ],
    ],
    route: () => [
      [
        'Route',
        {
          ...choice(
            look.route ?? '',
            ROUTES.map(route => [route, ROUTE_NAMES[route]] as const),
            value => {
              set({ route: value as ScribblesRoute });
            },
            locked,
          ),
          differs: differs('route'),
        },
      ],
    ],
    begin: () => [
      [
        'Begin',
        {
          ...choice(
            look.begin ?? '',
            LINE_ENDS.map(end => [end, END_NAMES[end]] as const),
            value => {
              set({ begin: value as ScribblesLineEnd });
            },
            locked,
          ),
          differs: differs('begin'),
        },
      ],
    ],
    end: () => [
      [
        'End',
        {
          ...choice(
            look.end ?? '',
            LINE_ENDS.map(end => [end, END_NAMES[end]] as const),
            value => {
              set({ end: value as ScribblesLineEnd });
            },
            locked,
          ),
          differs: differs('end'),
        },
      ],
    ],
    dash: () => [
      [
        'Stroke type',
        {
          ...choice(
            look.dash ?? '',
            DASHES.map(dash => [dash, DASH_NAMES[dash]] as const),
            value => {
              set({ dash: value as ScribblesDash });
            },
            locked,
          ),
          differs: differs('dash'),
        },
      ],
    ],
    size: () => [
      [
        'Size',
        {
          ...choice(
            look.size === undefined ? '' : String(look.size),
            sizes.map(size => String(size)),
            value => {
              set({ size: Number(value) });
            },
            locked,
          ),
          differs: differs('size'),
        },
      ],
    ],
    colour: () => [
      [
        'Colour',
        {
          swatch: look.colour ?? '',
          swatches: PALETTE.map(name => [name, named(name), colourOf(name)] as const),
          set: value => {
            set({ colour: value });
          },
          lock: locked,
          differs: differs('colour'),
        },
      ],
      [
        'Colour value',
        {
          ...typed(
            look.colour !== undefined && COLOUR_VALUE.test(look.colour) ? look.colour : '',
            value => {
              valued(host, value, colour => {
                set({ colour });
              });
            },
            locked,
          ),
          differs: differs('colour'),
        },
      ],
    ],
    fill: () => [
      [
        fill,
        {
          swatch: look.fill ?? '',
          swatches: [
            [NO_FILL, `No ${fill.toLowerCase()}`, NO_FILL_SHOWN] as const,
            ...PALETTE.map(name => [name, named(name), colourOf(name)] as const),
          ],
          set: value => {
            set({ fill: value });
          },
          lock: locked,
          differs: differs('fill'),
        },
      ],
      [
        `${fill} value`,
        {
          ...typed(
            look.fill !== undefined && COLOUR_VALUE.test(look.fill) ? look.fill : '',
            value => {
              valued(host, value, fill => {
                set({ fill });
              });
            },
            locked,
          ),
          differs: differs('fill'),
        },
      ],
    ],
    font: () => [
      [
        'Font',
        {
          ...choice(
            look.font ?? '',
            FONTS.map(font => [font, FONT_NAMES[font]] as const),
            value => {
              set({ font: value as ScribblesFont });
            },
            locked,
          ),
          differs: differs('font'),
        },
      ],
    ],
    textSize: () => [
      [
        'Text size',
        {
          ...choice(
            look.textSize === undefined ? '' : String(look.textSize),
            textSizes.map(size => String(size)),
            value => {
              set({ textSize: Number(value) });
            },
            locked,
          ),
          differs: differs('textSize'),
        },
      ],
    ],
    weight: () => [
      [
        'Weight',
        {
          ...choice(
            look.weight ?? '',
            WEIGHTS.map(weight => [weight, WEIGHT_NAMES[weight]] as const),
            value => {
              set({ weight: value as ScribblesWeight });
            },
            locked,
          ),
          differs: differs('weight'),
        },
      ],
    ],
    italic: () => [
      [
        'Italic',
        {
          field: look.italic ? 'italic' : '',
          set: value => {
            set({ italic: !!value });
          },
          tick: true,
          lock: locked,
          differs: differs('italic'),
        },
      ],
    ],
    align: () => [
      [
        'Alignment',
        {
          ...choice(
            look.align ?? '',
            ALIGNS.map(align => [align, ALIGN_NAMES[align]] as const),
            value => {
              set({ align: value as ScribblesAlign });
            },
            locked,
          ),
          differs: differs('align'),
        },
      ],
    ],
    textColour: () => [
      [
        'Text colour',
        {
          swatch: look.textColour ?? '',
          swatches: PALETTE.map(name => [name, named(name), colourOf(name)] as const),
          set: value => {
            set({ textColour: value });
          },
          lock: locked,
          differs: differs('textColour'),
        },
      ],
      [
        'Text colour value',
        {
          ...typed(
            look.textColour !== undefined && COLOUR_VALUE.test(look.textColour) ? look.textColour : '',
            value => {
              valued(host, value, textColour => {
                set({ textColour });
              });
            },
            locked,
          ),
          differs: differs('textColour'),
        },
      ],
    ],
  };
  return has.flatMap(key => rows[key]());
}
