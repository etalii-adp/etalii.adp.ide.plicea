/* The canvas of Scribbles as the page opens it: its items, its toolbox and its properties. */
import {
  type DeepReadonly,
  type Item,
  type MenuEntry,
  type PlaneView,
  type Point,
  type Presence,
  type Shown,
  type Tool,
  type ToolHost,
  NOTE_ENTRY,
  NOTE_OFFER,
  idsOf,
  pickedOf,
  toolBy,
  useNotesHere,
} from '../../../../../../core/client/portal/tool/kit';
import { DEFAULTS, type ScribblesDocument, type ScribblesEnd } from '../../document';
import type { VNode } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import { adds, addsOf, choose, middleOfSight, editsOf, primitiveGroups, showPen } from './edits-of';
import {
  type Eraser,
  LABEL,
  MEMO,
  type PenLook,
  SELECT,
  WAYS,
  type Way,
  chosen,
  eraserOf,
  isLine,
  isPen,
  isText,
  lineLookOf,
  lineWay,
  lookOf,
  sized,
  textLookOf,
  wayIcon,
  wayName,
} from '../ways';
import {
  ATTACHED,
  DEEDS,
  DRAWN,
  type Deed,
  ERASED,
  JOINED,
  LABELED,
  LOOKED,
  MEMOED,
  called,
  kindOf,
  named,
  namedIn,
  written,
} from './words-of-scribbles';
import {
  type Added,
  type Drawn,
  type LineLook,
  type TextLook,
  addStroke,
  newObjectId,
} from '../../format/operations/shapes';
import { addLine, setLook, sharedLook } from '../../format/operations/looks-and-lines';
import { primitiveOf } from '../../../../../libraries/library-shapes/0.0.1/public';
import { lookRows } from './look-rows';
import { measure } from '../objects/letters';
import { leading, nth } from '../../../../../../core/platform/present';

/* What adds an entry of the Toolbox to the drawing that shows, as it is drawn now: a shape of the primitive, with its
   middle where it was let go, or in the middle of what is in sight where it was added by a double click or by Enter,
   as large on the screen at every zoom. It is selected afterwards. */
let adding: ((entry: string, at?: Point) => void) | null = null;

/* the menu of a selection, at a place of the page: what the Edit menu has for it, where it lies, and Delete; and
   Collaborate, where the page offers it (spec 102, FR-001) */
function selectionMenu(
  host: ToolHost,
  item: Item,
  doc: DeepReadonly<ScribblesDocument> | null | undefined,
  x: number,
  y: number,
  on: string | undefined,
  notes: readonly MenuEntry[],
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
      ...(on ? [] : (['-', ...notes] as const)),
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
      notes: true,
      /* where the surface of a document was left is of the window, by the id of the document: it is kept with the
     window's own state, as the view of a level is, and not in the document's file */
      View: shown => {
        /* the document that is drawn takes the commands for what is selected in it, as it is drawn now, and what the
       Toolbox adds; those for a note that is selected are the document area's */
        const notes = useNotesHere();
        const noted = notes?.picked.join(' ');
        if (!noted) {
          host.shell.edits.takes(() => editsOf(host, shown));
        }
        /* a note that is selected is moved and not drawn over, as every selection is */
        useLayoutEffect(() => {
          if (noted) {
            choose(host, SELECT);
          }
        }, [noted]);
        const shapes = addsOf(host, shown);
        adding = (entry, at) => {
          if (entry === NOTE_ENTRY) {
            choose(host, SELECT);
            void notes?.add(at ?? middleOfSight());
          } else {
            shapes(entry, at);
          }
        };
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
          choose: way => {
            choose(host, way);
          },
          size: by => {
            if (sized(chosen, chosen.way, by)) {
              host.shell.redraw({ sheet: true });
            }
          },
          /* what is selected is what the document area has marked: the ids of its objects, in one text */
          selected: idsOf(shown.picked),
          select: ids => {
            shown.pick(pickedOf(ids));
          },
          did: (what, ids, by) => written(host, shown.item, `${DEEDS[what]} ${called(namedIn(shown.doc, ids))}`, by),
          asks: (x, y, on) => {
            /* with Select chosen first, as from the Toolbox */
            const action = (): void => adding?.(NOTE_ENTRY, { x, y });
            const entries = (notes?.entries() ?? []).map(one => Object.assign({}, one, { action }));
            selectionMenu(host, shown.item, shown.doc, x, y, on, entries);
          },
          /* what the others are doing while the drawing is shared, and what this page is doing (spec 102) */
          presence: () => host.collaboration.presence(shown.item),
          watch: changed => host.collaboration.watch(shown.item, changed),
          report: what => {
            host.collaboration.report(shown.item, what);
          },
          followOne: id => {
            host.collaboration.follow(shown.item, id);
          },
          writes: isText(chosen.way) ? textLookOf(chosen, chosen.way) : null,
          /* a label or a memo that was typed has the id it was shown under, and is selected once it is written, with
         Select chosen, as a shape that is added is */
          wrote: (memo, id, by) => {
            const ids = [id];
            return adds(host, shown, memo ? MEMOED : LABELED, doc => by(doc, () => ids.pop() ?? newObjectId()));
          },
          /* what an object says once it was typed anew is one command: a label or a memo that says nothing is deleted,
         and is selected no more */
          reworded: (id, emptied, by) => {
            const [object] = namedIn(shown.doc, [id]);
            const what = !object ? 'text' : object.type === 'text' ? kindOf(object) : `text of ${kindOf(object)}`;
            return written(host, shown.item, `${emptied ? 'Delete' : 'Edit'} ${what}`, by).then(done => {
              if (done && emptied && object?.type === 'text') {
                shown.pick(pickedOf(idsOf(shown.picked).filter(one => one !== id)));
              }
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
        if (!objects.length) {
          return null;
        }
        const shared = sharedLook(doc, ids);
        const [one] = leading(objects, 1);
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
              ? nth(ATTACHED, tied)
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
      [NOTE_OFFER, ...primitiveGroups()],
      (entry, at) => adding?.(entry, at),
      locked,
      {
        groups: WAYS,
        chosen: chosen.way,
        choose: way => {
          choose(host, way);
        },
      },
      'Search shapes',
    );
  };
};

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
