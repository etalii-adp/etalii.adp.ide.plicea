/* The properties of what is chosen on the canvas, and what the toolbox adds. */
import {
  $maybe,
  type Edits,
  type Item,
  type Point,
  type PropSheet,
  type Shown,
  type ToolHost,
  type ToolboxGroup,
  choice,
  idsOf,
  pickedOf,
} from '../../../../../../core/client/portal/tool/kit';
import {
  AREA_ERASER,
  ERASER_SIZES,
  type LABEL,
  MEMO,
  SELECT,
  chooseWay,
  chosen,
  isLine,
  isPen,
  isText,
  lineLookOf,
  lookOf,
  setEraserOf,
  setLineLookOf,
  setLookOf,
  setTextLookOf,
  textLookOf,
  wayIcon,
  wayName,
} from '../ways';
import { type Added, type Look, addShape } from '../../format/operations/shapes';
import { lookRows } from './look-rows';
import type { SharedLook } from '../../format/operations/looks-and-lines';
import {
  type AsLines,
  PASTE_STEP,
  backward,
  copied,
  duplicate,
  forward,
  paste,
  toBack,
  toFront,
} from '../../format/operations';
import { objectLines, objectsOf } from '../../disk/disk';
import type { ScribblesDocument } from '../../document';
import { SHAPED, called, namedIn, written } from './words-of-scribbles';
import { primitiveOf, primitivesBy, spelled } from '../../../../../libraries/library-shapes/0.0.1/public';
import { Sketch } from '../objects.tsx';
import { remove } from '../../format/operations/move-and-erase';
import { leading } from '../../../../../../core/platform/present';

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
              if (setEraserOf(chosen, Number(value))) {
                host.shell.redraw();
              }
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
    if (setTextLookOf(chosen, to)) {
      host.shell.redraw();
    }
    host.shell.redraw({ view: false, sheet: true });
  };
  const has: Array<keyof Look> = ['font', 'textSize', 'weight', 'italic', 'align', 'colour'];
  if (way === MEMO) {
    has.push('fill');
  }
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
  if (way === AREA_ERASER) {
    return eraserSheet(host);
  }
  if (isText(way)) {
    return textSheet(host, way);
  }
  if (!isPen(way) && !isLine(way)) {
    return null;
  }
  const drawsOtherwise = (to: Look): void => {
    if (isPen(way) ? setLookOf(chosen, way, to) : setLineLookOf(chosen, to)) {
      host.shell.redraw();
    }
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
export function showPen(host: ToolHost, item: Item, locked: boolean): void {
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
export function choose(host: ToolHost, way: string): void {
  if (chooseWay(chosen, way)) {
    host.shell.redraw({ sheet: true });
  }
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
  if (!room || !placed) {
    return undefined;
  }
  const { left, top, width, height } = room.getBoundingClientRect();
  const [x, y, k] = leading(placed.slice(1).map(Number), 3);
  const [px, py] = at ? [at.x - left, at.y - top] : [width / 2, height / 2];
  return { place: [(px - x) / k, (py - y) / k], zoom: k };
}

/** The middle of the drawing that shows, as a point of the page. */
export function middleOfSight(): Point | undefined {
  const { left, top, width, height } = $maybe('#doc #sc-surface')?.getBoundingClientRect() ?? {};
  return left === undefined || top === undefined || !width || !height
    ? undefined
    : { x: left + width / 2, y: top + height / 2 };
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
export function adds(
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
    if (!done) {
      return false;
    }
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
export const primitiveGroups = (): ToolboxGroup[] =>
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

/* What the toolbox adds to the canvas. */
export function addsOf(host: ToolHost, shown: Shown<ScribblesDocument>): (entry: string, at?: Point) => void {
  return (entry, at) => {
    const primitive = entry.startsWith(SHAPE) ? entry.slice(SHAPE.length) : '';
    const sight = onSurface(at);
    if (!primitiveOf(primitive) || !sight) {
      return;
    }
    void adds(host, shown, SHAPED, drawing => addShape(drawing, primitive, sight.place, sight.zoom));
  };
}

/* What a drawing that shows takes of the commands for what is selected in it, as it is when it is asked. Each is one
   command of the history, named by what it was done to. What is copied is kept as the lines the file would hold,
   with the document it is from; a paste into that document puts the copies a step beside what they are copies of,
   one into another document in the middle of what is in sight, and every further paste a step further. What is
   pasted or duplicated is selected afterwards, and so is everything by Select All, for which Select is chosen. */
export function editsOf(host: ToolHost, shown: Shown<ScribblesDocument>): Edits {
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
    if (doc) {
      host.shell.clipboard.set({ of: COPIED_OF, from: item.id, lines: copied(doc as ScribblesDocument, ids, AS) });
    }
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
        if (done) {
          shown.pick('');
        }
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
              () => {
                host.shell.clipboard.set({ ...was, into: item.id, times: before + 1 });
              },
            );
          }),
    duplicate: changes(() => {
      copies(`Duplicate ${what}`, drawing => duplicate(drawing, ids, AS));
    }),
    selectAll: doc?.objects.length
      ? () => {
          select(
            host,
            shown,
            doc.objects.map(object => object.id),
          );
        }
      : 'The drawing holds nothing',
    toFront: ordered('Bring to front', toFront),
    forward: ordered('Bring forward', forward),
    backward: ordered('Send backward', backward),
    toBack: ordered('Send to back', toBack),
    remove: changes(() => {
      void written(host, item, `Delete ${what}`, drawing => remove(drawing, ids)).then(done => {
        /* what was deleted is selected no more */
        if (done) {
          shown.pick('');
        }
      });
    }),
  };
}
