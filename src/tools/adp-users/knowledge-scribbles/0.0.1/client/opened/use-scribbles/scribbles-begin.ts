/* Beginning a stroke, a line, a shape or a text on a Scribbles canvas, and going on with it. */
import type { ScribblesDocument, ScribblesObject, ScribblesText } from '../../../document';
import type { Added, LineLook, TextLook } from '../../../format/operations/shapes';
import {
  type Acting,
  CLICK,
  MEMO_BOX,
  MEMO_LEAST,
  SNAP,
  type Tied,
  type Tying,
  type Writing,
  changeOf,
  ties,
} from '../../opened';
import { addLabel, addMemo, setText } from '../../../format/operations/move-and-erase';
import { tenth } from '../../../format/geometry/traced';
import { measure } from '../../objects/letters';
import { nth } from '../../../../../../../core/platform/present';
import { sizedBy } from '../../../format/geometry/erased';
import { type Handle, drawnAnew, inFrame } from '../../../format/geometry/touched';
import { GESTURES, addsToSelection, toggled } from '../../../../../../../core/client/portal/tool/kit';
import { endAt, endOn, under } from '../../../format/geometry';
import type { ScribblesChosen } from './scribbles-chosen';
import type { ScribblesState } from './scribbles-kept';

/** What the other parts of the page take from here. */
export interface ScribblesBeginParts {
  readonly typeInto: (object: ScribblesObject, at?: { x: number; y: number }, fresh?: TextLook) => void;
  readonly begin: (doing: Writing, x: number, y: number) => void;
  readonly toggle: (x: number, y: number) => void;
  readonly lineAt: (doing: Tying, x: number, y: number) => Tied | null;
  readonly take: (event: PointerEvent, where: { x: number; y: number }) => boolean;
  readonly goOn: (doing: Acting, event: PointerEvent, where: { x: number; y: number }) => void;
}

/* what it is handed */
interface ScribblesBeginPartsGiven {
  readonly selected: readonly string[];
  readonly writes: TextLook | null;
  readonly wrote: (
    memo: boolean,
    id: string,
    by: (doc: ScribblesDocument, make: () => string) => Added,
  ) => Promise<boolean>;
  readonly reworded: (
    id: string,
    emptied: boolean,
    by: (doc: ScribblesDocument) => ScribblesDocument,
  ) => Promise<boolean>;
  readonly locked: boolean;
  readonly line: Required<LineLook> | null;
}

/** Beginning a stroke, a line, a shape or a text on a Scribbles canvas, and going on with it. */
export function makeScribblesBegin(
  { selected, writes, wrote, reworded, locked, line }: ScribblesBeginPartsGiven,
  {
    select,
    type,
    at,
    typing,
    room,
    wait,
    held,
    retell,
    objects,
    acting,
    tie,
    trailing,
    lifting,
    trailed,
  }: ScribblesState,
  { leaving, shown, onPlane, lone, frame, ids, current, all, stretch, place }: ScribblesChosen,
): ScribblesBeginParts {
  const typeInto = (object: ScribblesObject, at?: { x: number; y: number }, fresh?: TextLook): void => {
    if (!fresh && (selected.length !== 1 || selected[0] !== object.id)) {
      select([object.id]);
    }
    type({
      object,
      fresh,
      typed: {
        id: object.id,
        at,
        done: (text, nowhere) => {
          leaving.current(text, nowhere);
        },
      },
    });
  };
  /* A label that is new, where the surface was clicked: the middle of its first line is there. A memo that is new, in
     the box that was drawn, or as large as one is on the screen where the surface was only clicked. Both say nothing
     yet, are written as the way writes, and have an id no object that shows has. */
  const begin = (doing: Writing, x: number, y: number): void => {
    if (!writes) {
      return;
    }
    const among = { objects: shown };
    let added: Added;
    if (doing.kind === 'label') {
      added = addLabel(among, [x, y], '-', writes);
    } else {
      const k = at.current.k;
      const drawn = Math.abs(x - doing.x) >= MEMO_LEAST / k && Math.abs(y - doing.y) >= MEMO_LEAST / k;
      const box = drawn
        ? {
            x: Math.min(x, doing.x),
            y: Math.min(y, doing.y),
            width: Math.abs(x - doing.x),
            height: Math.abs(y - doing.y),
          }
        : { x: doing.x, y: doing.y, width: MEMO_BOX[0] / k, height: MEMO_BOX[1] / k };
      added = addMemo(among, box, '-', writes);
    }
    const made = added.doc.objects[added.doc.objects.length - 1];
    if (!added.ids.length || made?.type !== 'text') {
      return;
    }
    const empty: ScribblesText = { ...made, text: '' };
    if (doing.kind === 'label') {
      empty.y = tenth(empty.y - measure(empty)[1] / 2);
    }
    typeInto(empty, undefined, writes);
  };
  /* The text that was typed is left (FR-034): what it says then is one command, and nothing where it says what it
     said. A label or a memo that is new is added, and shows as it will be until the document holds it; one that says
     nothing is none. An object that was typed into says what was typed from here on, and a label or a memo that says
     nothing is gone. The surface has the focus again where it went nowhere, so the keys are its own. */
  leaving.current = (text, nowhere) => {
    const was = typing;
    if (!was) {
      return;
    }
    type(null);
    if (nowhere) {
      room.current?.focus({ preventScroll: true });
    }
    const { object, fresh } = was;
    if (fresh) {
      if (object.type !== 'text') {
        return;
      }
      const memo = object.form === 'memo';
      const by = (drawing: ScribblesDocument, make: () => string): Added =>
        memo
          ? addMemo(
              drawing,
              { x: object.x, y: object.y, width: object.width ?? 0, height: object.height ?? 0 },
              text,
              fresh,
              make,
              measure,
            )
          : addLabel(drawing, [object.x, object.y], text, fresh, make);
      const added = by({ objects: shown }, () => object.id);
      const made = added.doc.objects[added.doc.objects.length - 1];
      if (!added.ids.length || !made) {
        return;
      }
      const gone = (): void => {
        wait(list => list.filter(one => one !== made));
      };
      wait(list => [...list, made]);
      wrote(memo, made.id, by).then(written => {
        if (!written) {
          gone();
        }
      }, gone);
      return;
    }
    const { id } = object;
    const before = { objects: held };
    const after = setText(before, id, text, measure);
    if (after === before) {
      return;
    }
    const now = after.objects.find(one => one.id === id);
    retell({ id, object: now ? nth(sizedBy([now], measure), 0) : null, until: objects });
    const back = (): void => {
      retell(null);
    };
    /* it says nothing now where it is gone, or is a shape or a line that carries no text any more */
    const emptied = !now || (now.type !== 'stroke' && !now.text);
    reworded(id, emptied, drawing => setText(drawing, id, text, measure)).then(written => {
      if (!written) {
        back();
      }
    }, back);
  };
  /* A press with Select chosen takes what is selected, where it is on it (FR-028, FR-029): a handle of the frame
     scales or turns; with Shift held a frame is drawn, or the object is added or taken out by a click; an object is
     selected alone, unless it is selected already, and is moved with the selection; a place within the frame moves
     the selection; and the empty surface draws a frame that selects what it touches, or a click there selects
     nothing. A document that cannot be changed is selected in and nothing more. Answers whether the press is taken:
     one that is not, with Ctrl held or on a document that cannot be changed, is a click or moves the surface. Space,
     the middle button and two fingers move the surface with Select chosen as well. */
  const take = (event: PointerEvent, where: { x: number; y: number }): boolean => {
    const [x, y] = onPlane(where.x, where.y);
    const began = { pointer: event.pointerId, x, y, at: where, far: false };
    const handle = (event.target instanceof Element ? event.target : null)
      ?.closest('[data-handle]')
      ?.getAttribute('data-handle');
    if (lone && !locked && (handle === 'from' || handle === 'to' || handle === 'bend')) {
      acting.current =
        handle === 'bend'
          ? { ...began, kind: 'bend', line: lone }
          : { ...began, kind: 'end', line: lone, which: handle };
      return true;
    }
    if (handle && frame && !locked) {
      acting.current =
        handle === 'turn'
          ? { ...began, kind: 'turn', ids, frame }
          : { ...began, kind: 'scale', ids, frame, handle: handle as Handle };
      return true;
    }
    if (event.shiftKey) {
      acting.current = { ...began, kind: 'band', adds: addsToSelection(event) };
      return true;
    }
    if (locked || ((event.ctrlKey || event.metaKey) && addsToSelection(event))) {
      return false;
    }
    const slack = CLICK / at.current.k;
    const on = under(current, x, y, slack);
    const within = !!frame && inFrame(frame, x, y, slack);
    if (!on && !within) {
      /* where a left drag moves the canvas, a drag from the empty surface moves it and a click there selects nothing */
      if (GESTURES.leftDrag === 'move') {
        return false;
      }
      acting.current = { ...began, kind: 'band', adds: false };
      return true;
    }
    if (on) {
      const among = selected.includes(on.id);
      if (!among) {
        select([on.id]);
      }
      acting.current = { ...began, kind: 'move', ids: among ? ids : [on.id], on: on.id };
      return true;
    }
    if (within) {
      acting.current = { ...began, kind: 'move', ids, on: '' };
      return true;
    }
    return false;
  };
  /* the object under a place is added to what is selected, or taken out of it */
  const toggle = (x: number, y: number): void => {
    const on = under(current, x, y, CLICK / at.current.k);
    if (on) {
      select(toggled(selected, on.id));
    }
  };
  /* The line a gesture makes with the pointer at a place of the surface (FR-021, FR-022): the end that is dragged is
     on the nearest anchor point of the shape that is there, or a little beside it, and loose where no shape is; the
     bend of a curve is where the pointer is, counted from the middle between its ends. */
  const lineAt = (doing: Tying, x: number, y: number): Tied | null => {
    if (doing.kind === 'bend') {
      const [from, to] = [endAt(doing.line.from, all), endAt(doing.line.to, all)];
      return { line: { ...doing.line, bend: [tenth(x - (from.x + to.x) / 2), tenth(y - (from.y + to.y) / 2)] } };
    }
    const end = endOn(shown, x, y, SNAP / at.current.k);
    const on = { on: end.object, anchor: end.anchor };
    if (doing.kind === 'end') {
      return { line: { ...doing.line, [doing.which]: end }, ...on };
    }
    return line ? { line: { id: '', type: 'line', order: 0, ...line, from: doing.from, to: end }, ...on } : null;
  };
  /* the gesture on what is selected goes on to where the pointer is: the layer of the selection is placed there, the
     frame that is drawn reaches there, or the line shows as it would be */
  const goOn = (doing: Acting, event: PointerEvent, where: { x: number; y: number }): void => {
    if (!doing.far && Math.hypot(where.x - doing.at.x, where.y - doing.at.y) < CLICK) {
      return;
    }
    const [x, y] = onPlane(where.x, where.y);
    if (doing.kind === 'band' || doing.kind === 'memo') {
      doing.far = true;
      stretch([Math.min(x, doing.x), Math.min(y, doing.y), Math.abs(x - doing.x), Math.abs(y - doing.y)]);
      return;
    }
    if (doing.kind === 'label') {
      doing.far = true;
      return;
    }
    if (ties(doing)) {
      doing.far = true;
      tie(lineAt(doing, x, y));
      return;
    }
    if (!doing.far) {
      doing.far = true;
      const goes = new Set(doing.ids);
      const anew = drawnAnew(shown, goes);
      trailing.current = anew.length ? { lines: anew, with: shown.filter(object => goes.has(object.id)) } : null;
      lifting({ ids: goes, anew: anew.length ? new Set(anew.map(one => one.id)) : undefined });
    }
    const change = changeOf(doing, x, y, event.shiftKey);
    place(change.placed);
    const along = trailing.current;
    if (along) {
      trailed(change.by({ objects: [...along.with, ...along.lines] }).objects);
    }
  };
  return { typeInto, begin, toggle, lineAt, take, goOn };
}
