/* Diagram: Scribbles, a surface without an edge to draw on. The ways to work on it are in the Toolbox (tools-ways.ts):
   Select and the five pens. With a pen chosen the Properties show what it draws with, and with objects selected what
   they have in common; both are changed there, the selection for all of it at once. A stroke that is drawn, a look
   that is changed, and a selection that is moved, scaled, turned or deleted are each one command of the history,
   named by what it was done to. What is selected is of the window: it is what the document area has marked. */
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
import type { DeepReadonly, Item, PropRow, PropSheet } from '../../../ide/types';
import {
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  PALETTE,
  PENS,
  SIZES,
  type ScribblesDash,
  type ScribblesDocument,
  type ScribblesObject,
  type ScribblesPen,
} from './tools-document';
import { colourOf } from './tools-objects.tsx';
import {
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
  type AsLines,
  type Look,
  type Pasted,
  type SharedLook,
} from './tools-operations';
import { Scribbles, type Deed } from './tools-view.tsx';
import { chooseWay, chosen, isPen, lookOf, SELECT, setLookOf, sized, wayIcon, wayName, WAYS } from './tools-ways';

/* what the history calls what is done to a drawing: a stroke that is drawn, and what is done to a selection, with what
   the selection is */
const DRAWN = 'Draw stroke';
const LOOKED = 'Change';
const DEEDS: Record<Deed, string> = { move: 'Move', scale: 'Scale', turn: 'Turn' };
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

/* The rows a look is shown and changed with: its pen type, its stroke type, its size, and its colour, as one of the
   palette or as a value; of these the ones that what is shown has (has). What several objects do not have the same
   has no value in look, and its row says that they differ. set is told what was chosen, a key at a time. */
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
          differs: differs('colour'),
        },
      ],
    ],
  };
  return has.flatMap(key => rows[key]());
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
    groups: [
      ['Draws with', lookRows({ has: ['dash', 'size', 'colour'], look: lookOf(chosen, way) }, drawsOtherwise, false)],
    ],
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

/* ---- the commands of the Edit menu and of the menu of a selection (FR-042, FR-043) ----------------------------- */

/* objects as the lines of a file and back, as the storage has them: what is copied is kept as lines */
const AS: AsLines = { lines: scribblesLines, objects: scribblesObjects };
/* what a drawing copies and pastes, among everything a window may have copied */
const COPIED_OF = 'scribbles';
const NOTHING_SELECTED = 'Nothing is selected';
/* the middle of what is in sight of the drawing that shows, as a place of its surface */
function middleInSight(): [number, number] | undefined {
  const room = $maybe('#doc #sc-surface');
  const placed = /^translate\((-?[\d.]+) (-?[\d.]+)\) scale\((-?[\d.e-]+)\)$/.exec(
    $maybe('#doc #sc-plane')?.getAttribute('transform') ?? '',
  );
  if (!room || !placed) return undefined;
  const { width, height } = room.getBoundingClientRect();
  const [x, y, k] = placed.slice(1).map(Number);
  return [(width / 2 - x) / k, (height / 2 - y) / k];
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
  const select = (to: readonly string[]): void => {
    choose(SELECT);
    shown.pick(to.join(SEPARATES));
  };
  /* a command for what is selected, in a document that can be changed */
  const changes = (run: () => void): (() => void) | string => why || (ids.length ? run : NOTHING_SELECTED);
  const ordered = (label: string, by: (doc: ScribblesDocument, ids: readonly string[]) => ScribblesDocument) =>
    changes(() => void written(item, label, drawing => by(drawing, ids)));
  const copy = (): void => {
    if (doc) kept.set({ of: COPIED_OF, from: item.id, lines: copied(doc as ScribblesDocument, ids, AS) });
  };
  /* writes what makes copies, and selects the copies once they are written */
  const copies = (label: string, make: (doc: ScribblesDocument) => Pasted, then?: () => void): void => {
    let made: string[] = [];
    void written(item, label, drawing => {
      const pasted = make(drawing);
      made = pasted.ids;
      return pasted.doc;
    }).then(done => {
      if (!done) return;
      then?.();
      select(made);
    });
  };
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
    selectAll: doc?.objects.length ? () => select(doc.objects.map(object => object.id)) : 'The drawing holds nothing',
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
    /* the document that is drawn takes the commands for what is selected in it, as it is drawn now */
    takesEdits(() => editsOf(shown));
    return Scribbles({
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
    const what = called(objects);
    return {
      icon: stroke ? wayIcon(stroke) : 'cursor',
      colour: 'orange',
      title: named(what),
      subtitle: stroke ? wayName(stroke) : objects.length === 1 ? 'Selected' : 'Selected together',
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
