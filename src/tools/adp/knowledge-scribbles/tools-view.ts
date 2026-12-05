/* Diagram: Scribbles, a surface without an edge to draw on. The ways to work on it are in the Toolbox (tools-ways.ts):
   Select and the five pens, and a connection line of each route; under them the Toolbox offers the primitives
   (tools-primitives.ts) group by group, each with its drawing, to be dragged onto the surface or added by a double
   click, and searches them by their name. With a pen or a line chosen the Properties show what it draws with, with
   the area eraser how large its circle is, and with objects selected what they have in common; all are changed there,
   the selection for all of it at once. A stroke or a line that is drawn, a shape that is added, a look that is
   changed, a selection that is moved, scaled, turned or deleted, an end or the bend of a line that is put elsewhere,
   and what one drag of an eraser took are each one command of the history, named by what it was done to. What is
   selected is of the window: it is what the document area has marked. */
import { $maybe } from '../../../common/dom';
import { menu, toast } from '../../../common/popups';
import { editEntries, takesEdits, type Edits } from '../../../ide/edits';
import { lockedWhy, unwritable } from '../../../ide/model';
import { inspect, uninspect } from '../../../ide/open';
import { repaint } from '../../../ide/repaint';
import { keep, state } from '../../../ide/state';
import { project } from '../../../ide/storage';
import { copied as kept, scribblesLines, scribblesObjects } from '../../../storage';
import { toolOffers } from '../../../ide/toolbox';
import { choice, editor, editSeveral, typed, type Shown, type Tool } from '../../../ide/tools/shared';
import type { ToolboxGroup } from '../../../ide/toolbox.tsx';
import type { DeepReadonly, Item, Point, PropRow, PropSheet } from '../../../ide/types';
import {
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  LINE_ENDS,
  NO_FILL,
  PALETTE,
  PENS,
  ROUTES,
  SIZES,
  type ScribblesDash,
  type ScribblesDocument,
  type ScribblesLineEnd,
  type ScribblesObject,
  type ScribblesPen,
  type ScribblesRoute,
} from './tools-document';
import { colourOf, Sketch } from './tools-objects.tsx';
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
import { AREA_ERASER, chooseWay, chosen, ERASER_SIZES, eraserOf, isLine, isPen } from './tools-ways';
import { lineLookOf, lineWay, lookOf, SELECT, setEraserOf } from './tools-ways';
import { setLineLookOf, setLookOf, sized, wayIcon, wayName, WAYS } from './tools-ways';

/* what the history calls what is done to a drawing: a stroke and a line that are drawn, and what is done to a
   selection, with what the selection is */
const DRAWN = 'Draw stroke';
const JOINED = 'Draw line';
const ERASED = 'Erase';
const SHAPED = 'Add shape';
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
  object.type === 'text' ? (object.form === 'memo' ? 'memo' : 'text') : object.type;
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

/* a colour that is typed as its value: told where it is one, and said how one is written where it is not */
const valued = (value: string, set: (colour: string) => void): void => {
  const colour = value.toLowerCase();
  if (COLOUR_VALUE.test(colour)) set(colour);
  else {
    if (value) toast('A colour value is written as #rrggbb, as #1a7f5c.');
    repaint('properties');
  }
};
/* what no fill is shown as among the colours of a fill: a square with a line through it */
const NO_FILL_SHOWN =
  'linear-gradient(to top right, transparent calc(50% - 1px), var(--red) calc(50% - 1px), var(--red) calc(50% + 1px), transparent calc(50% + 1px))';
/* The rows a look is shown and changed with: its pen type, its stroke type, its size, its colour, as one of the
   palette or as a value, and the fill of a shape, which is one of them or none; of these the ones that what is shown
   has (has). What several objects do not have the same has no value in look, and its row says that they differ. set
   is told what was chosen, a key at a time. */
function lookRows({ has, look }: SharedLook, set: (to: Look) => void, locked: boolean): PropRow[] {
  const differs = (key: keyof Look): boolean => look[key] === undefined;
  const sizes =
    look.size === undefined || (SIZES as readonly number[]).includes(look.size)
      ? SIZES
      : [...SIZES, look.size].sort((a, b) => a - b);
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
        'Fill',
        {
          swatch: look.fill ?? '',
          swatches: [
            [NO_FILL, 'No fill', NO_FILL_SHOWN] as const,
            ...PALETTE.map(name => [name, named(name), colourOf(name)] as const),
          ],
          set: value => set({ fill: value }),
          lock: locked,
          differs: differs('fill'),
        },
      ],
      [
        'Fill value',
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
              if (setEraserOf(chosen, Number(value))) repaint('editor');
              repaint('properties');
            },
            false,
          ),
        ],
      ],
    ],
  ],
});
/* The sheet of the pen, of the connection line or of the area eraser that is chosen, as the Properties show it while
   nothing is marked: what it draws or erases with next. A line is drawn with what is at its begin and at its end
   beside the look of its line; its route is the way that is chosen. The stroke eraser has nothing to choose. */
let penShown: PropSheet | null = null;
const penSheet = (): PropSheet | null => {
  const { way } = chosen;
  if (way === AREA_ERASER) return eraserSheet();
  if (!isPen(way) && !isLine(way)) return null;
  const drawsOtherwise = (to: Look): void => {
    if (isPen(way) ? setLookOf(chosen, way, to) : setLineLookOf(chosen, to)) repaint('editor');
    repaint('properties');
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

/* ---- the commands of the Edit menu and of the menu of a selection (FR-042, FR-043) ----------------------------- */

/* objects as the lines of a file and back, as the storage has them: what is copied is kept as lines */
const AS: AsLines = { lines: scribblesLines, objects: scribblesObjects };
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
   told that it was. */
function adds(
  shown: Shown<ScribblesDocument>,
  label: string,
  make: (doc: ScribblesDocument) => Added,
  then?: () => void,
): void {
  let made: string[] = [];
  void written(shown.item, label, drawing => {
    const added = make(drawing);
    made = added.ids;
    return added.doc;
  }).then(done => {
    if (!done) return;
    then?.();
    select(shown, made);
  });
}

/* ---- the primitives the Toolbox offers (FR-015, FR-016) --------------------------------------------------------- */

/* what an entry of the Toolbox that is a primitive is called: the name a shape has for it, after what says it is one */
const SHAPE = 'shape:';
/* the primitives the tool has as the Toolbox offers them, group by group, each with its drawing and its name */
const primitiveGroups = (): ToolboxGroup[] =>
  primitivesBy().map(group => ({
    title: group.title,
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
    adds(shown, SHAPED, drawing => addShape(drawing, primitive, sight.place, sight.zoom));
  };
}
/* What a drawing that shows takes of the commands for what is selected in it, as it is when it is asked. Each is one
   command of the history, named by what it was done to. What is copied is kept as the lines the file would hold,
   with the document it is from; a paste into that document puts the copies a step beside what they are copies of,
   one into another document in the middle of what is in sight, and every further paste a step further. What is
   pasted or duplicated is selected afterwards, and so is everything by Select All, for which Select is chosen. */
function editsOf(shown: Shown<ScribblesDocument>): Edits {
  const { item, doc } = shown;
  const why = lockedWhy(item) ?? unwritable(item) ?? '';
  const objects = namedIn(doc, idsOf(shown.picked));
  const ids = objects.map(object => object.id);
  const what = called(objects);
  /* a command for what is selected, in a document that can be changed */
  const changes = (run: () => void): (() => void) | string => why || (ids.length ? run : NOTHING_SELECTED);
  const ordered = (label: string, by: (doc: ScribblesDocument, ids: readonly string[]) => ScribblesDocument) =>
    changes(() => void written(item, label, drawing => by(drawing, ids)));
  const copy = (): void => {
    if (doc) kept.set({ of: COPIED_OF, from: item.id, lines: copied(doc as ScribblesDocument, ids, AS) });
  };
  /* writes what makes copies, and selects the copies once they are written */
  const copies = (label: string, make: (doc: ScribblesDocument) => Added, then?: () => void): void =>
    adds(shown, label, make, then);
  const was = kept.get(COPIED_OF);
  const lines = was?.lines ?? [];
  const pasting = scribblesObjects(lines) ?? [];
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
              () => kept.set({ ...was, into: item.id, times: before + 1 }),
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
/* the menu of a selection, at a place of the page: what the Edit menu has for it, where it lies, and Delete */
function selectionMenu(x: number, y: number): void {
  menu(
    [
      ...editEntries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...editEntries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...editEntries(['remove']),
    ],
    x,
    y,
  );
}

const tool = editor<ScribblesDocument>({
  /* where the surface of a document was left is of the window, by the id of the document: it is kept with the
     window's own state, as the view of a level is, and not in the document's file */
  View: shown => {
    /* the document that is drawn takes the commands for what is selected in it, as it is drawn now, and what the
       Toolbox adds */
    takesEdits(() => editsOf(shown));
    adding = addsOf(shown);
    return Scribbles({
      ...shown,
      left: state.views[shown.item.id],
      leave: to => {
        state.views[shown.item.id] = to;
        keep();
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
        if (sized(chosen, chosen.way, by)) repaint('editor', 'properties');
      },
      /* what is selected is what the document area has marked: the ids of its objects, in one text */
      selected: idsOf(shown.picked),
      select: ids => shown.pick(ids.join(SEPARATES)),
      did: (what, ids, by) => written(shown.item, `${DEEDS[what]} ${called(namedIn(shown.doc, ids))}`, by),
      asks: selectionMenu,
    });
  },
  empty: () => ({ objects: [] }),
  /* What is selected shows what its objects have of a look in common, and is given another look there, all of it as
     one command (FR-030): a stroke alone what it was drawn with, several what any of them has, and where they differ
     that they do. */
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
    const what = called(objects);
    return {
      icon: stroke ? wayIcon(stroke) : line ? wayIcon(lineWay(line.route ?? DEFAULTS.route)) : 'cursor',
      colour: line ? 'blue' : 'orange',
      title: named(what),
      subtitle: stroke
        ? wayName(stroke)
        : line
          ? ATTACHED[tied]
          : (shape ?? (objects.length === 1 ? 'Selected' : 'Selected together')),
      groups: [
        [
          stroke ? 'Drawn with' : 'Look',
          lookRows(shared, to => void written(item, `${LOOKED} ${what}`, drawing => setLook(drawing, ids, to)), locked),
        ],
      ],
    };
  },
});

/* Shows a document, and says what the Toolbox and the Properties have for it: the ways to work, of which one is
   chosen, the primitives that are added to it, which the Toolbox searches, and with a pen or a line chosen what it
   draws with.
   A document that cannot be changed offers no way and adds nothing, and says why. */
export const view: Tool = (area, item) => {
  const locked = lockedWhy(item) ?? unwritable(item) ?? '';
  /* before the document is drawn: with the sheet of a pen in the Properties no stroke is marked */
  showPen(item, !!locked);
  /* what the Toolbox adds is added to the document that is drawn, once it is */
  adding = null;
  tool(area, item);
  toolOffers(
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
