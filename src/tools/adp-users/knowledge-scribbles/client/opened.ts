import type { VNode } from 'preact';
import {
  ALIGNS,
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  FONTS,
  LINE_ENDS,
  NO_FILL,
  PALETTE,
  PENS,
  ROUTES,
  SIZES,
  TEXT_SIZES,
  WEIGHTS,
  type ScribblesAlign,
  type ScribblesDash,
  type ScribblesDocument,
  type ScribblesFont,
  type ScribblesLineEnd,
  type ScribblesObject,
  type ScribblesPen,
  type ScribblesRoute,
  type ScribblesWeight,
  type ScribblesEnd,
  type ScribblesLine,
} from '../document';
import { Sketch } from './objects.tsx';
import { colourOf, measure } from './objects';
import { primitiveOf, primitivesBy, spelled } from './primitives';
import {
  addLine,
  addShape,
  addStroke,
  backward,
  copied,
  duplicate,
  forward,
  newObjectId,
  paste,
  PASTE_STEP,
  remove,
  setLook,
  sharedLook,
  toBack,
  toFront,
  type Added,
  type AsLines,
  type Look,
  type SharedLook,
  type LineLook,
  type Drawn,
  type TextLook,
  eraseStrokes,
  eraseArea,
  move as moveBy,
  turn,
  scale,
} from './operations';
import {
  AREA_ERASER,
  chooseWay,
  chosen,
  ERASER_SIZES,
  eraserOf,
  isLine,
  isPen,
  isText,
  LABEL,
  lineLookOf,
  lineWay,
  lookOf,
  MEMO,
  SELECT,
  setEraserOf,
  setLineLookOf,
  setLookOf,
  setTextLookOf,
  sized,
  textLookOf,
  wayIcon,
  wayName,
  WAYS,
  type Way,
  type PenLook,
  type Eraser,
} from './ways';
import { objectLines, objectsOf } from '../disk/disk';
import {
  $maybe,
  choice,
  idsOf,
  pickedOf,
  typed,
  type DeepReadonly,
  type Edits,
  type Item,
  type Point,
  type PropRow,
  type PropSheet,
  type Shown,
  type Tool,
  type ToolboxGroup,
  toolBy,
  type ToolHost,
  type Presence,
  type PlaneView,
  zoomedAround,
} from '../../../../core/client/common/tool/kit';
import { type Frame, type Handle, tenth, said, handleAt, scaling, PEN_LOOKS, type Among, routeOf } from './geometry';

/* what the history calls what is done to a drawing: a stroke and a line that are drawn, and what is done to a
   selection, with what the selection is */
const DRAWN = 'Draw stroke';

const JOINED = 'Draw line';

const ERASED = 'Erase';

const SHAPED = 'Add shape';

const LABELLED = 'Add label';

const MEMOED = 'Add memo';

const LOOKED = 'Change';

const DEEDS: Record<Deed, string> = {
  move: 'Move',
  scale: 'Scale',
  turn: 'Turn',
  reconnect: 'Reconnect',
  bend: 'Bend',
};

/* what an object is called */
const kindOf = (object: DeepReadonly<ScribblesObject>): string =>
  object.type === 'text' ? (object.form === 'memo' ? 'memo' : 'label') : object.type;

/* the objects of a document that are named, in its order */
const namedIn = (
  doc: DeepReadonly<ScribblesDocument> | null | undefined,
  ids: readonly string[],
): DeepReadonly<ScribblesObject>[] => {
  const has = new Set(ids);
  return (doc?.objects ?? []).filter(object => has.has(object.id));
};

/* what is selected as the history and the Properties call it: one object by what it is, several by how many */
const called = (objects: readonly DeepReadonly<ScribblesObject>[]): string =>
  objects.length === 1 ? kindOf(objects[0]) : `${objects.length} objects`;

/* the selection as the document area keeps it, in the one text it has for what is marked, and back */

const DASH_NAMES: Record<ScribblesDash, string> = {
  solid: 'Solid',
  dashed: 'Dashed',
  dotted: 'Dotted',
  'dash-dot': 'Dash-dot',
};

const named = (word: string): string => word[0].toUpperCase() + word.slice(1);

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

const WEIGHT_NAMES: Record<ScribblesWeight, string> = {
  light: 'Light',
  normal: 'Normal',
  semibold: 'Semibold',
  bold: 'Bold',
};

const ALIGN_NAMES: Record<ScribblesAlign, string> = { left: 'Left', centre: 'Centre', right: 'Right' };

/* what a line that is selected alone says of its ends, by how many of them are on a shape */
const ATTACHED = ['Loose at both ends', 'On a shape at one end', 'Between two anchor points'] as const;

const END_NAMES: Record<ScribblesLineEnd, string> = {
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
const written = (
  host: ToolHost,
  item: Item,
  label: string,
  by: (doc: ScribblesDocument) => ScribblesDocument,
): Promise<boolean> =>
  host.shell
    .editSeveral(() => {
      const held = host.hierarchy.doc<ScribblesDocument>(item);
      if (held === undefined) return undefined;
      const doc = (held ?? { objects: [] }) as ScribblesDocument;
      const next = by(doc);
      return next === doc ? undefined : [{ item, doc: next }];
    }, label)
    .then(done => {
      host.shell.redraw();
      return done;
    });

/* a colour that is typed as its value: told where it is one, and said how one is written where it is not */
const valued = (host: ToolHost, value: string, set: (colour: string) => void): void => {
  const colour = value.toLowerCase();
  if (COLOUR_VALUE.test(colour)) set(colour);
  else {
    if (value) host.shell.toast('A colour value is written as #rrggbb, as #1a7f5c.');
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
function lookRows(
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
            value => set({ pen: value as ScribblesPen }),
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
            value => set({ route: value as ScribblesRoute }),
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
            value => set({ begin: value as ScribblesLineEnd }),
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
            value => set({ end: value as ScribblesLineEnd }),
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
            value => set({ dash: value as ScribblesDash }),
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
            value => set({ size: Number(value) }),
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
          set: value => set({ colour: value }),
          lock: locked,
          differs: differs('colour'),
        },
      ],
      [
        'Colour value',
        {
          ...typed(
            look.colour !== undefined && COLOUR_VALUE.test(look.colour) ? look.colour : '',
            value => valued(host, value, colour => set({ colour })),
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
          set: value => set({ fill: value }),
          lock: locked,
          differs: differs('fill'),
        },
      ],
      [
        `${fill} value`,
        {
          ...typed(
            look.fill !== undefined && COLOUR_VALUE.test(look.fill) ? look.fill : '',
            value => valued(host, value, fill => set({ fill })),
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
            value => set({ font: value as ScribblesFont }),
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
            value => set({ textSize: Number(value) }),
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
            value => set({ weight: value as ScribblesWeight }),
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
          set: value => set({ italic: !!value }),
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
            value => set({ align: value as ScribblesAlign }),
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
          set: value => set({ textColour: value }),
          lock: locked,
          differs: differs('textColour'),
        },
      ],
      [
        'Text colour value',
        {
          ...typed(
            look.textColour !== undefined && COLOUR_VALUE.test(look.textColour) ? look.textColour : '',
            value => valued(host, value, textColour => set({ textColour })),
            locked,
          ),
          differs: differs('textColour'),
        },
      ],
    ],
  };
  return has.flatMap(key => rows[key]());
}

/* the sheet of the area eraser: how large its circle is, across, in pixels of the screen */
const eraserSheet = (host: ToolHost): PropSheet => ({
  icon: wayIcon(AREA_ERASER),
  colour: 'pink',
  title: wayName(AREA_ERASER),
  subtitle: 'Erases next',
  groups: [
    [
      'Erases with',
      [
        [
          'Size',
          choice(
            String(chosen.eraser),
            ERASER_SIZES.map(size => [String(size), `${size} px`] as const),
            value => {
              if (setEraserOf(chosen, Number(value))) host.shell.redraw();
              host.shell.redraw({ view: false, sheet: true });
            },
            false,
          ),
        ],
      ],
    ],
  ],
});

/* the sheet of the label or of the memo that is chosen: how a text is written next, a memo on its background */
const textSheet = (host: ToolHost, way: typeof LABEL | typeof MEMO): PropSheet => {
  const writesOtherwise = (to: Look): void => {
    if (setTextLookOf(chosen, to)) host.shell.redraw();
    host.shell.redraw({ view: false, sheet: true });
  };
  const has: (keyof Look)[] = ['font', 'textSize', 'weight', 'italic', 'align', 'colour'];
  if (way === MEMO) has.push('fill');
  return {
    icon: wayIcon(way),
    colour: 'green',
    title: wayName(way),
    subtitle: 'Writes next',
    groups: [['Writes with', lookRows(host, { has, look: textLookOf(chosen, way) }, writesOtherwise, false, true)]],
  };
};

/* The sheet of the pen, of the connection line, of the area eraser or of the label or memo that is chosen, as the
   Properties show it while nothing is marked: what it draws, erases or writes with next. A line is drawn with what is
   at its begin and at its end beside the look of its line; its route is the way that is chosen. The stroke eraser has
   nothing to choose. */
let penShown: PropSheet | null = null;

const penSheet = (host: ToolHost): PropSheet | null => {
  const { way } = chosen;
  if (way === AREA_ERASER) return eraserSheet(host);
  if (isText(way)) return textSheet(host, way);
  if (!isPen(way) && !isLine(way)) return null;
  const drawsOtherwise = (to: Look): void => {
    if (isPen(way) ? setLookOf(chosen, way, to) : setLineLookOf(chosen, to)) host.shell.redraw();
    host.shell.redraw({ view: false, sheet: true });
  };
  const draws: SharedLook = isPen(way)
    ? { has: ['dash', 'size', 'colour'], look: lookOf(chosen, way) }
    : { has: ['begin', 'end', 'dash', 'size', 'colour'], look: lineLookOf(chosen, way) };
  return {
    icon: wayIcon(way),
    colour: isPen(way) ? 'orange' : 'blue',
    title: wayName(way),
    subtitle: 'Draws next',
    groups: [['Draws with', lookRows(host, draws, drawsOtherwise, false)]],
  };
};

/* With a pen or a line chosen on a document that is selected and can be changed, the Properties show what it draws
   with; otherwise they show what they showed without it. The sheet brings no tool window up: a document that is
   opened leaves the Problems, or whatever shows in the place of the Properties, where they show. */
function showPen(host: ToolHost, item: Item, locked: boolean): void {
  const sheet = locked || host.hierarchy.selected() !== item ? null : penSheet(host);
  if (!sheet) {
    host.properties.uninspect(penShown);
    penShown = null;
  } else if (!penShown || host.properties.inspected() !== penShown) {
    penShown = sheet;
    host.properties.inspect(sheet, () => penSheet(host), false);
  }
}

/* another way is chosen: the document area shows it, and with it the Toolbox and the Properties */
function choose(host: ToolHost, way: string): void {
  if (chooseWay(chosen, way)) host.shell.redraw({ sheet: true });
}

/* ---- the commands of the Edit menu and of the menu of a selection (FR-042, FR-043) ----------------------------- */

/* objects as the lines of a file and back, as the storage has them: what is copied is kept as lines */
const AS: AsLines = { lines: objectLines, objects: objectsOf };

/* what a drawing copies and pastes, among everything a window may have copied */
const COPIED_OF = 'scribbles';

const NOTHING_SELECTED = 'Nothing is selected';

/* A place of the surface of the drawing that shows, and the zoom it shows at: where a point of the page is on it, or
   without one the middle of what is in sight. */
function onSurface(at?: Point): { place: [number, number]; zoom: number } | undefined {
  const room = $maybe('#doc #sc-surface');
  const placed = /^translate\((-?[\d.]+) (-?[\d.]+)\) scale\((-?[\d.e-]+)\)$/.exec(
    $maybe('#doc #sc-plane')?.getAttribute('transform') ?? '',
  );
  if (!room || !placed) return undefined;
  const { left, top, width, height } = room.getBoundingClientRect();
  const [x, y, k] = placed.slice(1).map(Number);
  const [px, py] = at ? [at.x - left, at.y - top] : [width / 2, height / 2];
  return { place: [(px - x) / k, (py - y) / k], zoom: k };
}

/* the middle of what is in sight of the drawing that shows, as a place of its surface */
const middleInSight = (): [number, number] | undefined => onSurface()?.place;

/* what is selected from here on: Select is chosen for it, so that it is moved and not drawn over */
function select(host: ToolHost, shown: Shown<ScribblesDocument>, to: readonly string[]): void {
  choose(host, SELECT);
  shown.pick(pickedOf(to));
}

/* Writes what adds objects to a drawing, as one command, and selects what was added once it is written; then is
   told that it was. Answers whether it was written. */
function adds(
  host: ToolHost,
  shown: Shown<ScribblesDocument>,
  label: string,
  make: (doc: ScribblesDocument) => Added,
  then?: () => void,
): Promise<boolean> {
  let made: string[] = [];
  return written(host, shown.item, label, drawing => {
    const added = make(drawing);
    made = added.ids;
    return added.doc;
  }).then(done => {
    if (!done) return false;
    then?.();
    select(host, shown, made);
    return true;
  });
}

/* ---- the primitives the Toolbox offers (FR-015, FR-016) --------------------------------------------------------- */

/* what an entry of the Toolbox that is a primitive is called: the name a shape has for it, after what says it is one */
const SHAPE = 'shape:';

/* the groups of primitives that show open by themselves; the others show folded until they are opened */
const OPEN_GROUPS: readonly string[] = ['basic'];

/* the primitives the tool has as the Toolbox offers them, group by group, each with its drawing and its name */
const primitiveGroups = (): ToolboxGroup[] =>
  primitivesBy().map(group => ({
    title: group.title,
    folded: !OPEN_GROUPS.includes(group.group),
    /* two beside each other, as the ways to work above them are */
    two: true,
    entries: group.primitives.map(primitive => ({
      id: SHAPE + spelled(primitive),
      label: primitive.name,
      drawing: Sketch({ primitive }),
    })),
  }));

/* What adds an entry of the Toolbox to the drawing that shows, as it is drawn now: a shape of the primitive, with its
   middle where it was let go, or in the middle of what is in sight where it was added by a double click or by Enter,
   as large on the screen at every zoom. It is selected afterwards. */
let adding: ((entry: string, at?: Point) => void) | null = null;

function addsOf(host: ToolHost, shown: Shown<ScribblesDocument>): (entry: string, at?: Point) => void {
  return (entry, at) => {
    const primitive = entry.startsWith(SHAPE) ? entry.slice(SHAPE.length) : '';
    const sight = onSurface(at);
    if (!primitiveOf(primitive) || !sight) return;
    void adds(host, shown, SHAPED, drawing => addShape(drawing, primitive, sight.place, sight.zoom));
  };
}

/* What a drawing that shows takes of the commands for what is selected in it, as it is when it is asked. Each is one
   command of the history, named by what it was done to. What is copied is kept as the lines the file would hold,
   with the document it is from; a paste into that document puts the copies a step beside what they are copies of,
   one into another document in the middle of what is in sight, and every further paste a step further. What is
   pasted or duplicated is selected afterwards, and so is everything by Select All, for which Select is chosen. */
function editsOf(host: ToolHost, shown: Shown<ScribblesDocument>): Edits {
  const { item, doc } = shown;
  const why = host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item) ?? '';
  const objects = namedIn(doc, idsOf(shown.picked));
  const ids = objects.map(object => object.id);
  const what = called(objects);
  /* a command for what is selected, in a document that can be changed */
  const changes = (run: () => void): (() => void) | string => why || (ids.length ? run : NOTHING_SELECTED);
  const ordered = (label: string, by: (doc: ScribblesDocument, ids: readonly string[]) => ScribblesDocument) =>
    changes(() => void written(host, item, label, drawing => by(drawing, ids)));
  const copy = (): void => {
    if (doc)
      host.shell.clipboard.set({ of: COPIED_OF, from: item.id, lines: copied(doc as ScribblesDocument, ids, AS) });
  };
  /* writes what makes copies, and selects the copies once they are written */
  const copies = (label: string, make: (doc: ScribblesDocument) => Added, then?: () => void): void =>
    void adds(host, shown, label, make, then);
  const was = host.shell.clipboard.get(COPIED_OF);
  const lines = was?.lines ?? [];
  const pasting = objectsOf(lines) ?? [];
  return {
    cut: changes(() => {
      copy();
      void written(host, item, `Cut ${what}`, drawing => remove(drawing, ids)).then(done => {
        if (done) shown.pick('');
      });
    }),
    copy: ids.length ? copy : NOTHING_SELECTED,
    paste:
      why ||
      (!was || !pasting.length
        ? 'Nothing was copied from a drawing'
        : () => {
            /* how often it was pasted into this document before */
            const before = was.into === item.id ? (was.times ?? 0) : 0;
            const middle = was.from === item.id ? undefined : middleInSight();
            const far = PASTE_STEP * before;
            copies(
              `Paste ${called(pasting)}`,
              drawing =>
                paste(
                  drawing,
                  lines,
                  AS,
                  middle ? { about: [middle[0] + far, middle[1] + far] } : { step: before + 1 },
                ),
              () => host.shell.clipboard.set({ ...was, into: item.id, times: before + 1 }),
            );
          }),
    duplicate: changes(() => copies(`Duplicate ${what}`, drawing => duplicate(drawing, ids, AS))),
    selectAll: doc?.objects.length
      ? () =>
          select(
            host,
            shown,
            doc.objects.map(object => object.id),
          )
      : 'The drawing holds nothing',
    toFront: ordered('Bring to front', toFront),
    forward: ordered('Bring forward', forward),
    backward: ordered('Send backward', backward),
    toBack: ordered('Send to back', toBack),
    remove: changes(() => {
      void written(host, item, `Delete ${what}`, drawing => remove(drawing, ids)).then(done => {
        /* what was deleted is selected no more */
        if (done) shown.pick('');
      });
    }),
  };
}

/* the menu of a selection, at a place of the page: what the Edit menu has for it, where it lies, and Delete; and
   Collaborate, where the page offers it (spec 102, FR-001) */
function selectionMenu(
  host: ToolHost,
  item: Item,
  doc: DeepReadonly<ScribblesDocument> | null | undefined,
  x: number,
  y: number,
  on?: string,
): void {
  const together = host.collaboration.offer(item);
  /* a shape or a text that says something is linked with an item of another document (ide-links), by its id */
  const object = on ? doc?.objects.find(one => one.id === on) : undefined;
  const said = object && (object.type === 'shape' || object.type === 'text') && object.text?.trim();
  const link = said ? host.links.entry(item, object.id, host.hierarchy.lockedWhy(item) ?? null) : null;
  host.shell.menu(
    [
      ...host.shell.edits.entries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...host.shell.edits.entries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...host.shell.edits.entries(['remove']),
      ...(link ? ['-' as const, link] : []),
      ...(together ? ['-' as const, together] : []),
    ],
    x,
    y,
  );
}

/* the template's component, which draws a document */
type ScribblesView = (
  props: Shown<ScribblesDocument> & Left & Pens & Selects & Texts & Together & { host: ToolHost },
) => VNode;

/* where the surface of a document was left, if it was, and what keeps where it is left now */
export interface Left {
  left: PlaneView | undefined;
  leave: (view: PlaneView) => void;
}

const toolWith = (Scribbles: ScribblesView): Tool =>
  toolBy(host =>
    host.shell.editor<ScribblesDocument>({
      /* where the surface of a document was left is of the window, by the id of the document: it is kept with the
     window's own state, as the view of a level is, and not in the document's file */
      View: shown => {
        /* the document that is drawn takes the commands for what is selected in it, as it is drawn now, and what the
       Toolbox adds */
        host.shell.edits.takes(() => editsOf(host, shown));
        adding = addsOf(host, shown);
        return Scribbles({
          ...shown,
          host,
          left: host.shell.viewOf(shown.item.id),
          leave: to => {
            host.shell.setView(shown.item.id, to);
          },
          way: chosen.way,
          look: isPen(chosen.way) ? lookOf(chosen, chosen.way) : null,
          line: isLine(chosen.way) ? lineLookOf(chosen, chosen.way) : null,
          eraser: eraserOf(chosen, chosen.way),
          /* the stroke has the id it was shown under, unless the document got an object of that id meanwhile */
          drew: (drawn, id) => {
            const ids = [id];
            return written(host, shown.item, DRAWN, doc => addStroke(doc, drawn, () => ids.pop() ?? newObjectId()));
          },
          /* and so has the line: the way stays the line, and nothing is selected, so the next one is drawn at once */
          joined: (from, to, look, id) => {
            const ids = [id];
            return written(
              host,
              shown.item,
              JOINED,
              doc => addLine(doc, from, to, look, () => ids.pop() ?? newObjectId()).doc,
            );
          },
          /* what one drag of an eraser took is one command */
          erased: by => written(host, shown.item, ERASED, by),
          choose: way => choose(host, way),
          size: by => {
            if (sized(chosen, chosen.way, by)) host.shell.redraw({ sheet: true });
          },
          /* what is selected is what the document area has marked: the ids of its objects, in one text */
          selected: idsOf(shown.picked),
          select: ids => shown.pick(pickedOf(ids)),
          did: (what, ids, by) => written(host, shown.item, `${DEEDS[what]} ${called(namedIn(shown.doc, ids))}`, by),
          asks: (x, y, on) => selectionMenu(host, shown.item, shown.doc, x, y, on),
          /* what the others are doing while the drawing is shared, and what this page is doing (spec 102) */
          presence: () => host.collaboration.presence(shown.item),
          watch: changed => host.collaboration.watch(shown.item, changed),
          report: what => host.collaboration.report(shown.item, what),
          followOne: id => host.collaboration.follow(shown.item, id),
          writes: isText(chosen.way) ? textLookOf(chosen, chosen.way) : null,
          /* a label or a memo that was typed has the id it was shown under, and is selected once it is written, with
         Select chosen, as a shape that is added is */
          wrote: (memo, id, by) => {
            const ids = [id];
            return adds(host, shown, memo ? MEMOED : LABELLED, doc => by(doc, () => ids.pop() ?? newObjectId()));
          },
          /* what an object says once it was typed anew is one command: a label or a memo that says nothing is deleted,
         and is selected no more */
          reworded: (id, emptied, by) => {
            const [object] = namedIn(shown.doc, [id]);
            const what = !object ? 'text' : object.type === 'text' ? kindOf(object) : `text of ${kindOf(object)}`;
            return written(host, shown.item, `${emptied ? 'Delete' : 'Edit'} ${what}`, by).then(done => {
              if (done && emptied && object?.type === 'text')
                shown.pick(pickedOf(idsOf(shown.picked).filter(one => one !== id)));
              return done;
            });
          },
        });
      },
      empty: () => ({ objects: [] }),
      /* What is selected shows what its objects have of a look in common, and is given another look there, all of it as
     one command (FR-030): a stroke alone what it was drawn with, several what any of them has, and where they differ
     that they do. A text that is written otherwise is as large as it measures here afterwards. */
      sheet: (doc, element, { item, locked }) => {
        const ids = idsOf(element);
        const objects = namedIn(doc, ids);
        if (!objects.length) return null;
        const shared = sharedLook(doc, ids);
        const [one] = objects;
        const stroke = objects.length === 1 && one.type === 'stroke' ? (one.pen ?? DEFAULTS.pen) : undefined;
        /* a shape alone is called by its primitive */
        const shape = objects.length === 1 && one.type === 'shape' ? primitiveOf(one.primitive)?.name : undefined;
        /* a line alone says what its ends are on, and has the icon of its route */
        const line = objects.length === 1 && one.type === 'line' ? one : undefined;
        const tied = line ? [line.from, line.to].filter(end => end.object !== undefined).length : 0;
        /* a label and a memo alone have the icon of their way */
        const text = objects.length === 1 && one.type === 'text' ? one : undefined;
        const what = called(objects);
        return {
          icon: stroke
            ? wayIcon(stroke)
            : line
              ? wayIcon(lineWay(line.route ?? DEFAULTS.route))
              : text
                ? wayIcon(text.form === 'memo' ? MEMO : LABEL)
                : 'cursor',
          colour: line ? 'blue' : text ? 'green' : 'orange',
          title: named(what),
          subtitle: stroke
            ? wayName(stroke)
            : line
              ? ATTACHED[tied]
              : (shape ?? (objects.length === 1 ? 'Selected' : 'Selected together')),
          groups: [
            [
              stroke ? 'Drawn with' : 'Look',
              lookRows(
                host,
                shared,
                to => void written(host, item, `${LOOKED} ${what}`, drawing => setLook(drawing, ids, to, measure)),
                locked,
                objects.every(object => object.type === 'text'),
              ),
            ],
          ],
        };
      },
    }),
  );

/* Shows a document, and says what the Toolbox and the Properties have for it: the ways to work, of which one is
   chosen, the primitives that are added to it, which the Toolbox searches, and with a pen or a line chosen what it
   draws with.
   A document that cannot be changed offers no way and adds nothing, and says why. */
/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({ Scribbles }: { Scribbles: ScribblesView }): Tool => {
  const tool = toolWith(Scribbles);
  return (area, item, host) => {
    const locked = host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item) ?? '';
    /* before the document is drawn: with the sheet of a pen in the Properties no stroke is marked */
    showPen(host, item, !!locked);
    /* what the Toolbox adds is added to the document that is drawn, once it is */
    adding = null;
    tool(area, item, host);
    host.toolbox.offers(
      item,
      'the surface',
      primitiveGroups(),
      (entry, at) => adding?.(entry, at),
      locked,
      { groups: WAYS, chosen: chosen.way, choose: way => choose(host, way) },
      'Search shapes',
    );
  };
};

/* how far a drawing zooms out and in: further both ways than a level, as what is drawn can be small and can be much */
export const LIMITS = { least: 0.1, most: 8 } as const;

export const NOTHING: ScribblesDocument['objects'] = [];

/* The way to work that is chosen, how its pen draws where it is one, how its line is drawn where it is a connection
   line and how it erases where it is an eraser, and what is told: that a stroke was drawn, or a line between two
   ends, with the id it is shown under until the document holds it, which answers whether it was written; that an
   eraser was dragged, as what it makes of the document; that a key chose another way; and that a key asked for a size
   wider or narrower. */
export interface Pens {
  way: Way;
  look: PenLook | null;
  line: Required<LineLook> | null;
  eraser: Eraser | null;
  drew: (drawn: Drawn, id: string) => Promise<boolean>;
  joined: (from: ScribblesEnd, to: ScribblesEnd, look: LineLook, id: string) => Promise<boolean>;
  erased: (by: (doc: ScribblesDocument) => ScribblesDocument) => Promise<boolean>;
  choose: (way: Way) => void;
  size: (by: 1 | -1) => void;
}

/* How a text is written where a label or a memo is the way, and what is told: that a label or a memo was typed, as
   what adds it under the id it is shown with until the document holds it, and that what an object says was typed
   anew, and whether it says nothing now, as what that makes of the document. Each answers whether it was written. */
export interface Texts {
  writes: TextLook | null;
  wrote: (memo: boolean, id: string, by: (doc: ScribblesDocument, make: () => string) => Added) => Promise<boolean>;
  reworded: (id: string, emptied: boolean, by: (doc: ScribblesDocument) => ScribblesDocument) => Promise<boolean>;
}

/* what is done to what is selected on the surface, as the history names it */
export type Deed = 'move' | 'scale' | 'turn' | 'reconnect' | 'bend';

/* What is selected, by the ids of its objects, and what is told: that other objects are selected, that something
   was done to the selection, as what it makes of the document, which answers whether it was written, and that the
   menu of the selection is asked for at a place of the page. What is selected is of the window. */
export interface Selects {
  selected: readonly string[];
  select: (ids: readonly string[]) => void;
  did: (what: Deed, ids: readonly string[], by: (doc: ScribblesDocument) => ScribblesDocument) => Promise<boolean>;
  /* the menu at a place of the page, of the object the pointer is on where there is one */
  asks: (x: number, y: number, on?: string) => void;
}

/* What the others are doing while the drawing is shared (spec 102): asked anew whenever it is drawn, and told when it
   changed; what this page does is reported, and following one of the others takes that one's view. */
export interface Together {
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: {
    pointer?: { x: number; y: number } | null;
    selection?: readonly string[];
    view?: { x: number; y: number; zoom: number };
    live?: string | null;
  }) => void;
  followOne: (id: string | null) => void;
}

/* how far the pointer may move, in pixels of the screen, for a press and a release to be a click */
export const CLICK = 4;

/* how large a handle of the frame is, and how far over the frame the one that turns is, in pixels of the screen */
export const HANDLE = 9;

export const TURNS_OVER = 22;

/* how large an anchor point shows, and how far beside a shape an end of a line still comes onto it, in pixels of the
   screen */
export const ANCHOR = 4;

export const SNAP = 8;

/* how large the box of a memo is that was clicked and not dragged, and how small a drag still is a click for it, in
   pixels of the screen */
export const MEMO_BOX = [200, 120] as const;

export const MEMO_LEAST = 8;

/* in what steps a turn goes while Shift is held, in degrees */
const TURN_STEP = 15;

/* how far an arrow key moves what is selected, and how far with Shift held */
export const NUDGE = 1;

export const NUDGE_FAR = 10;

export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/* An eraser that is dragged: its pointer and where it is on the page's surface; its path on the drawing, in
   stretches that each have how far its circle reached there, which is another with another size and at another zoom;
   and what it took so far: the drawing as it is without what the area eraser rubbed out, and the strokes the stroke
   eraser came over. */
export interface Rubbing {
  pointer: number;
  at: { x: number; y: number };
  runs: { path: number[]; radius: number }[];
  left: ScribblesObject[];
  marks: Set<string>;
  took: boolean;
}

/* What a drag of an eraser makes of a drawing: each stretch of its path in turn (FR-025, FR-026). */
export const erasedBy =
  (whole: boolean, runs: Rubbing['runs']) =>
  (doc: ScribblesDocument): ScribblesDocument =>
    runs.reduce((left, run) => (whole ? eraseStrokes : eraseArea)(left, run.path, run.radius), doc);

/* a pointer that is down on the surface, by its id: where it is */
export type Pointers = Map<number, { x: number; y: number }>;

/* what the pointers that are down do to the view they started on: one moves it, two zoom and move it */
export function moved(from: PlaneView, began: Pointers, now: Pointers): PlaneView {
  const [first, second] = [...began.keys()];
  const [a, b] = [began.get(first)!, now.get(first)!];
  if (second === undefined || !now.has(second)) return { k: from.k, x: from.x + b.x - a.x, y: from.y + b.y - a.y };
  const [c, d] = [began.get(second)!, now.get(second)!];
  const [wasX, wasY, isX, isY] = [(a.x + c.x) / 2, (a.y + c.y) / 2, (b.x + d.x) / 2, (b.y + d.y) / 2];
  const apart = Math.hypot(a.x - c.x, a.y - c.y) || 1;
  const zoomed = zoomedAround(from, Math.hypot(b.x - d.x, b.y - d.y) / apart, wasX, wasY, LIMITS);
  return { k: zoomed.k, x: zoomed.x + isX - wasX, y: zoomed.y + isY - wasY };
}

/* A gesture on what is selected: the pointer that makes it, where on the surface and on the page it went down, and
   whether it went further than a click does. A move is of the selection, from an object of it or from within its
   frame; a scaling is by a handle of the frame as it was, and a turn about its middle; a frame is drawn to select
   what it touches, instead of what is selected or, with Shift held, beside it. A line is drawn from the end it started at; an end of a line that is selected is put elsewhere,
   and the bend of a curve is. A label is clicked, and the box of a memo is drawn. */
export type Acting = { pointer: number; x: number; y: number; at: { x: number; y: number }; far: boolean } & (
  | { kind: 'label' }
  | { kind: 'memo' }
  | { kind: 'move'; ids: readonly string[]; on: string }
  | { kind: 'scale'; ids: readonly string[]; frame: Frame; handle: Handle }
  | { kind: 'turn'; ids: readonly string[]; frame: Frame }
  | { kind: 'band'; adds: boolean }
  | { kind: 'join'; from: ScribblesEnd }
  | { kind: 'end'; line: ScribblesLine; which: 'from' | 'to' }
  | { kind: 'bend'; line: ScribblesLine }
);

/* the gestures that place the layer of the selection, and the ones that show a line as it would be */
type Placing = Extract<Acting, { kind: 'move' | 'scale' | 'turn' }>;

export type Writing = Extract<Acting, { kind: 'label' | 'memo' }>;

export const begins = (doing: Acting): doing is Writing => doing.kind === 'label' || doing.kind === 'memo';

export type Tying = Extract<Acting, { kind: 'join' | 'end' | 'bend' }>;

export const ties = (doing: Acting): doing is Tying =>
  doing.kind === 'join' || doing.kind === 'end' || doing.kind === 'bend';

/* a line as it would be, and the shape and the anchor point of it that its dragged end is on */
export interface Tied {
  line: ScribblesLine;
  on?: string;
  anchor?: string;
}

/* What a move, a scaling or a turn comes to with the pointer at a place of the surface: how the layer of the
   selection is placed meanwhile, and what it is and makes of the document once the pointer is let go. A corner keeps
   the proportions unless Shift lets them go, and a turn goes in steps of fifteen degrees while Shift is held. A
   handle is dragged from where it was taken, wherever on it that was. */
export function changeOf(
  doing: Placing,
  x: number,
  y: number,
  shift: boolean,
): { placed: string; what: Deed; by: (doc: ScribblesDocument) => ScribblesDocument } {
  const { ids } = doing;
  if (doing.kind === 'move') {
    const [dx, dy] = [tenth(x - doing.x), tenth(y - doing.y)];
    return { placed: `translate(${dx} ${dy})`, what: 'move', by: doc => moveBy(doc, ids, dx, dy) };
  }
  const { frame } = doing;
  if (doing.kind === 'turn') {
    const [midX, midY] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
    const towards = (toX: number, toY: number): number => (Math.atan2(toY - midY, toX - midX) * 180) / Math.PI;
    const turned = towards(x, y) - towards(doing.x, doing.y);
    const by = shift ? Math.round(turned / TURN_STEP) * TURN_STEP : tenth(turned);
    return {
      placed: `rotate(${by} ${said(midX)} ${said(midY)})`,
      what: 'turn',
      by: doc => turn(doc, ids, by, [midX, midY], shift, measure),
    };
  }
  const [fromX, fromY] = handleAt(frame, doing.handle);
  const to = scaling(frame, doing.handle, [fromX + x - doing.x, fromY + y - doing.y], shift);
  const [aboutX, aboutY] = to.about;
  return {
    placed:
      `translate(${aboutX} ${aboutY}) rotate(${to.turn}) scale(${to.across} ${to.down}) ` +
      `rotate(${-to.turn}) translate(${-aboutX} ${-aboutY})`,
    what: 'scale',
    by: doc => scale(doc, ids, to, measure),
  };
}

/* how far the line of an object reaches beyond its box: half of what a stroke or a connection line is drawn as wide */
export const reachOf = (object: ScribblesObject): number =>
  object.type === 'stroke'
    ? ((object.size ?? 2) * PEN_LOOKS[object.pen ?? 'pen'].times * Math.max(1, ...(object.widths ?? []))) / 2
    : object.type === 'line'
      ? (object.size ?? DEFAULTS.size) / 2
      : 0;

/* what Framed shows and what its events do, worked out before it is drawn */
export function useFramed({
  frame,
  ids,
  reach,
  zoom,
  handles,
}: {
  frame: Frame;
  ids: string;
  reach: number;
  zoom: number;
  handles: boolean;
}) {
  const by = reach + 4 / zoom;
  const box = { x: frame.x - by, y: frame.y - by, width: frame.width + 2 * by, height: frame.height + 2 * by };
  const [midX, midY] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  const side = HANDLE / zoom;
  const over = box.y - TURNS_OVER / zoom;
  return { box, midX, midY, side, over, frame, ids, zoom, handles };
}

/* what Ends shows and what its events do, worked out before it is drawn */
export function useEnds({ line, among, zoom }: { line: ScribblesLine; among: Among; zoom: number }) {
  const route = routeOf(line, among);
  const r = said((HANDLE * 0.6) / zoom);
  return { route, r, line };
}
