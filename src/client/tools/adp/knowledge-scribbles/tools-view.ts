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
} from './tools-document';
import { colourOf, measure, Sketch } from './tools-objects.tsx';
import { primitiveOf, primitivesBy, spelled } from './tools-primitives';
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
} from './tools-operations';
import { Scribbles, type Deed } from './tools-view.tsx';
import { AREA_ERASER, chooseWay, chosen, ERASER_SIZES, eraserOf, isLine, isPen, isText } from './tools-ways';
import { LABEL, lineLookOf, lineWay, lookOf, MEMO, SELECT, setEraserOf } from './tools-ways';
import { setLineLookOf, setLookOf, setTextLookOf, sized, textLookOf, wayIcon, wayName, WAYS } from './tools-ways';
import { objectLines, objectsOf } from '../../../../service/tools/adp/knowledge-scribbles/disk/tools-disk';
import { capability, host } from '../../../common/tool/host';
import {
  $maybe,
  choice,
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
} from '../../../common/tool/kit';
/* what this tool needs of the page besides the core of the contract (src/client/common/tool/contract.ts) */
const needs = {
  toolbox: capability('toolbox'),
  edits: capability('edits'),
  clipboard: capability('clipboard'),
  collaborate: capability('collaborate'),
} as const;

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
const SEPARATES = ' ';
const idsOf = (picked: string): string[] => (picked ? picked.split(SEPARATES) : []);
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
const written = (item: Item, label: string, by: (doc: ScribblesDocument) => ScribblesDocument): Promise<boolean> =>
  host.documents
    .editSeveral(() => {
      const held = host.stores.project.content.doc<ScribblesDocument>(item);
      if (held === undefined) return undefined;
      const doc = (held ?? { objects: [] }) as ScribblesDocument;
      const next = by(doc);
      return next === doc ? undefined : [{ item, doc: next }];
    }, label)
    .then(done => {
      host.window.redraw();
      return done;
    });

/* a colour that is typed as its value: told where it is one, and said how one is written where it is not */
const valued = (value: string, set: (colour: string) => void): void => {
  const colour = value.toLowerCase();
  if (COLOUR_VALUE.test(colour)) set(colour);
  else {
    if (value) host.ui.toast('A colour value is written as #rrggbb, as #1a7f5c.');
    host.window.redraw({ view: false, sheet: true });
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
function lookRows({ has, look }: SharedLook, set: (to: Look) => void, locked: boolean, background = false): PropRow[] {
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
            value => valued(value, colour => set({ colour })),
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
            value => valued(value, fill => set({ fill })),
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
            value => valued(value, textColour => set({ textColour })),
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
const eraserSheet = (): PropSheet => ({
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
              if (setEraserOf(chosen, Number(value))) host.window.redraw();
              host.window.redraw({ view: false, sheet: true });
            },
            false,
          ),
        ],
      ],
    ],
  ],
});
/* the sheet of the label or of the memo that is chosen: how a text is written next, a memo on its background */
const textSheet = (way: typeof LABEL | typeof MEMO): PropSheet => {
  const writesOtherwise = (to: Look): void => {
    if (setTextLookOf(chosen, to)) host.window.redraw();
    host.window.redraw({ view: false, sheet: true });
  };
  const has: (keyof Look)[] = ['font', 'textSize', 'weight', 'italic', 'align', 'colour'];
  if (way === MEMO) has.push('fill');
  return {
    icon: wayIcon(way),
    colour: 'green',
    title: wayName(way),
    subtitle: 'Writes next',
    groups: [['Writes with', lookRows({ has, look: textLookOf(chosen, way) }, writesOtherwise, false, true)]],
  };
};
/* The sheet of the pen, of the connection line, of the area eraser or of the label or memo that is chosen, as the
   Properties show it while nothing is marked: what it draws, erases or writes with next. A line is drawn with what is
   at its begin and at its end beside the look of its line; its route is the way that is chosen. The stroke eraser has
   nothing to choose. */
let penShown: PropSheet | null = null;
const penSheet = (): PropSheet | null => {
  const { way } = chosen;
  if (way === AREA_ERASER) return eraserSheet();
  if (isText(way)) return textSheet(way);
  if (!isPen(way) && !isLine(way)) return null;
  const drawsOtherwise = (to: Look): void => {
    if (isPen(way) ? setLookOf(chosen, way, to) : setLineLookOf(chosen, to)) host.window.redraw();
    host.window.redraw({ view: false, sheet: true });
  };
  const draws: SharedLook = isPen(way)
    ? { has: ['dash', 'size', 'colour'], look: lookOf(chosen, way) }
    : { has: ['begin', 'end', 'dash', 'size', 'colour'], look: lineLookOf(chosen, way) };
  return {
    icon: wayIcon(way),
    colour: isPen(way) ? 'orange' : 'blue',
    title: wayName(way),
    subtitle: 'Draws next',
    groups: [['Draws with', lookRows(draws, drawsOtherwise, false)]],
  };
};
/* With a pen or a line chosen on a document that is selected and can be changed, the Properties show what it draws
   with; otherwise they show what they showed without it. The sheet brings no tool window up: a document that is
   opened leaves the Problems, or whatever shows in the place of the Properties, where they show. */
function showPen(item: Item, locked: boolean): void {
  const sheet = locked || host.window.selected() !== item ? null : penSheet();
  if (!sheet) {
    host.open.uninspect(penShown);
    penShown = null;
  } else if (!penShown || host.window.inspected() !== penShown) {
    penShown = sheet;
    host.open.inspect(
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
  if (chooseWay(chosen, way)) host.window.redraw({ sheet: true });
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
function select(shown: Shown<ScribblesDocument>, to: readonly string[]): void {
  choose(SELECT);
  shown.pick(to.join(SEPARATES));
}
/* Writes what adds objects to a drawing, as one command, and selects what was added once it is written; then is
   told that it was. Answers whether it was written. */
function adds(
  shown: Shown<ScribblesDocument>,
  label: string,
  make: (doc: ScribblesDocument) => Added,
  then?: () => void,
): Promise<boolean> {
  let made: string[] = [];
  return written(shown.item, label, drawing => {
    const added = make(drawing);
    made = added.ids;
    return added.doc;
  }).then(done => {
    if (!done) return false;
    then?.();
    select(shown, made);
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
function addsOf(shown: Shown<ScribblesDocument>): (entry: string, at?: Point) => void {
  return (entry, at) => {
    const primitive = entry.startsWith(SHAPE) ? entry.slice(SHAPE.length) : '';
    const sight = onSurface(at);
    if (!primitiveOf(primitive) || !sight) return;
    void adds(shown, SHAPED, drawing => addShape(drawing, primitive, sight.place, sight.zoom));
  };
}
/* What a drawing that shows takes of the commands for what is selected in it, as it is when it is asked. Each is one
   command of the history, named by what it was done to. What is copied is kept as the lines the file would hold,
   with the document it is from; a paste into that document puts the copies a step beside what they are copies of,
   one into another document in the middle of what is in sight, and every further paste a step further. What is
   pasted or duplicated is selected afterwards, and so is everything by Select All, for which Select is chosen. */
function editsOf(shown: Shown<ScribblesDocument>): Edits {
  const { item, doc } = shown;
  const why = host.items.lockedWhy(item) ?? host.items.unwritable(item) ?? '';
  const objects = namedIn(doc, idsOf(shown.picked));
  const ids = objects.map(object => object.id);
  const what = called(objects);
  /* a command for what is selected, in a document that can be changed */
  const changes = (run: () => void): (() => void) | string => why || (ids.length ? run : NOTHING_SELECTED);
  const ordered = (label: string, by: (doc: ScribblesDocument, ids: readonly string[]) => ScribblesDocument) =>
    changes(() => void written(item, label, drawing => by(drawing, ids)));
  const copy = (): void => {
    if (doc) needs.clipboard.set({ of: COPIED_OF, from: item.id, lines: copied(doc as ScribblesDocument, ids, AS) });
  };
  /* writes what makes copies, and selects the copies once they are written */
  const copies = (label: string, make: (doc: ScribblesDocument) => Added, then?: () => void): void =>
    void adds(shown, label, make, then);
  const was = needs.clipboard.get(COPIED_OF);
  const lines = was?.lines ?? [];
  const pasting = objectsOf(lines) ?? [];
  return {
    cut: changes(() => {
      copy();
      void written(item, `Cut ${what}`, drawing => remove(drawing, ids)).then(done => {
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
              () => needs.clipboard.set({ ...was, into: item.id, times: before + 1 }),
            );
          }),
    duplicate: changes(() => copies(`Duplicate ${what}`, drawing => duplicate(drawing, ids, AS))),
    selectAll: doc?.objects.length
      ? () =>
          select(
            shown,
            doc.objects.map(object => object.id),
          )
      : 'The drawing holds nothing',
    toFront: ordered('Bring to front', toFront),
    forward: ordered('Bring forward', forward),
    backward: ordered('Send backward', backward),
    toBack: ordered('Send to back', toBack),
    remove: changes(() => {
      void written(item, `Delete ${what}`, drawing => remove(drawing, ids)).then(done => {
        /* what was deleted is selected no more */
        if (done) shown.pick('');
      });
    }),
  };
}
/* the menu of a selection, at a place of the page: what the Edit menu has for it, where it lies, and Delete; and
   Collaborate, where the page offers it (spec 102, FR-001) */
function selectionMenu(item: Item, x: number, y: number): void {
  const together = needs.collaborate.offer(item);
  host.ui.menu(
    [
      ...needs.edits.entries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...needs.edits.entries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...needs.edits.entries(['remove']),
      ...(together ? ['-' as const, together] : []),
    ],
    x,
    y,
  );
}

const tool: Tool = toolBy(() =>
  host.documents.editor<ScribblesDocument>({
    /* where the surface of a document was left is of the window, by the id of the document: it is kept with the
     window's own state, as the view of a level is, and not in the document's file */
    View: shown => {
      /* the document that is drawn takes the commands for what is selected in it, as it is drawn now, and what the
       Toolbox adds */
      needs.edits.takes(() => editsOf(shown));
      adding = addsOf(shown);
      return Scribbles({
        ...shown,
        left: host.window.viewOf(shown.item.id),
        leave: to => {
          host.window.setView(shown.item.id, to);
        },
        way: chosen.way,
        look: isPen(chosen.way) ? lookOf(chosen, chosen.way) : null,
        line: isLine(chosen.way) ? lineLookOf(chosen, chosen.way) : null,
        eraser: eraserOf(chosen, chosen.way),
        /* the stroke has the id it was shown under, unless the document got an object of that id meanwhile */
        drew: (drawn, id) => {
          const ids = [id];
          return written(shown.item, DRAWN, doc => addStroke(doc, drawn, () => ids.pop() ?? newObjectId()));
        },
        /* and so has the line: the way stays the line, and nothing is selected, so the next one is drawn at once */
        joined: (from, to, look, id) => {
          const ids = [id];
          return written(shown.item, JOINED, doc => addLine(doc, from, to, look, () => ids.pop() ?? newObjectId()).doc);
        },
        /* what one drag of an eraser took is one command */
        erased: by => written(shown.item, ERASED, by),
        choose,
        size: by => {
          if (sized(chosen, chosen.way, by)) host.window.redraw({ sheet: true });
        },
        /* what is selected is what the document area has marked: the ids of its objects, in one text */
        selected: idsOf(shown.picked),
        select: ids => shown.pick(ids.join(SEPARATES)),
        did: (what, ids, by) => written(shown.item, `${DEEDS[what]} ${called(namedIn(shown.doc, ids))}`, by),
        asks: (x, y) => selectionMenu(shown.item, x, y),
        /* what the others are doing while the drawing is shared, and what this page is doing (spec 102) */
        presence: () => needs.collaborate.presence(shown.item),
        watch: changed => needs.collaborate.watch(shown.item, changed),
        report: what => needs.collaborate.report(shown.item, what),
        followOne: id => needs.collaborate.follow(shown.item, id),
        writes: isText(chosen.way) ? textLookOf(chosen, chosen.way) : null,
        /* a label or a memo that was typed has the id it was shown under, and is selected once it is written, with
         Select chosen, as a shape that is added is */
        wrote: (memo, id, by) => {
          const ids = [id];
          return adds(shown, memo ? MEMOED : LABELLED, doc => by(doc, () => ids.pop() ?? newObjectId()));
        },
        /* what an object says once it was typed anew is one command: a label or a memo that says nothing is deleted,
         and is selected no more */
        reworded: (id, emptied, by) => {
          const [object] = namedIn(shown.doc, [id]);
          const what = !object ? 'text' : object.type === 'text' ? kindOf(object) : `text of ${kindOf(object)}`;
          return written(shown.item, `${emptied ? 'Delete' : 'Edit'} ${what}`, by).then(done => {
            if (done && emptied && object?.type === 'text')
              shown.pick(
                idsOf(shown.picked)
                  .filter(one => one !== id)
                  .join(SEPARATES),
              );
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
              shared,
              to => void written(item, `${LOOKED} ${what}`, drawing => setLook(drawing, ids, to, measure)),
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
export const view: Tool = (area, item) => {
  const locked = host.items.lockedWhy(item) ?? host.items.unwritable(item) ?? '';
  /* before the document is drawn: with the sheet of a pen in the Properties no stroke is marked */
  showPen(item, !!locked);
  /* what the Toolbox adds is added to the document that is drawn, once it is */
  adding = null;
  tool(area, item);
  needs.toolbox.offers(
    item,
    'the surface',
    primitiveGroups(),
    (entry, at) => adding?.(entry, at),
    locked,
    { groups: WAYS, chosen: chosen.way, choose },
    'Search shapes',
  );
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'diagram'] as const;
