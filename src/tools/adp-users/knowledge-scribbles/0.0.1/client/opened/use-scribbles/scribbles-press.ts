/* Pressing on a Scribbles canvas, and finishing what was drawn there. */
import { type Acting, CLICK, type Pointers, type Rubbing, SNAP, begins, changeOf, ties } from '../../opened';
import { endOn, under } from '../../../format/geometry';
import { touched } from '../../../format/geometry/touched';
import {
  addsToSelection,
  joined as besides,
  menuAfterPress,
  moveButton,
} from '../../../../../../../core/client/portal/tool/kit';
import { addLine, setBend, setEnd } from '../../../format/operations/looks-and-lines';
import { ignored } from '../../../../../../../core/log';
import { type Eraser, MEMO, SELECT } from '../../ways';
import type { LineLook } from '../../../format/operations/shapes';
import type { ScribblesDocument, ScribblesEnd } from '../../../document';
import type { Deed } from '../words-of-scribbles';
import type { ScribblesChosen } from './scribbles-chosen';
import type { ScribblesBeginParts } from './scribbles-begin';
import type { ScribblesState } from './scribbles-kept';

/** What the other parts of the page take from here. */
export interface ScribblesPressParts {
  readonly finish: (doing: Acting, event: PointerEvent, where: { x: number; y: number }) => void;
  readonly restart: (pointers: Pointers) => void;
  readonly press: (event: PointerEvent) => void;
}

/* what it is handed */
interface ScribblesPressPartsGiven {
  readonly selected: readonly string[];
  readonly line: Required<LineLook> | null;
  readonly joined: (from: ScribblesEnd, to: ScribblesEnd, look: LineLook, id: string) => Promise<boolean>;
  readonly did: (
    what: Deed,
    ids: readonly string[],
    by: (doc: ScribblesDocument) => ScribblesDocument,
  ) => Promise<boolean>;
  readonly eraser: Eraser | null;
  readonly way:
    | 'select'
    | 'pen'
    | 'pencil'
    | 'brush'
    | 'marker'
    | 'highlighter'
    | 'eraser'
    | 'area-eraser'
    | 'line:straight'
    | 'line:curve'
    | 'line:angled'
    | 'line:rounded'
    | 'label'
    | 'memo';
  readonly locked: boolean;
}

/** Pressing on a Scribbles canvas, and finishing what was drawn there. */
export function makeScribblesPress(
  { selected, line, joined, did, eraser, way, locked }: ScribblesPressPartsGiven,
  { letGo, onPlane, stretch, current, shown, giveUpRub, ringAt, rubTo, showRubbed }: ScribblesChosen,
  {
    acting,
    at,
    select,
    tie,
    hover,
    wait,
    objects,
    lifting,
    placing,
    gesture,
    pan,
    typing,
    pen,
    rub,
    giveUp,
    erases,
    draws,
    follow,
    joins,
    types,
    space,
    clicked,
  }: ScribblesState,
  { typeInto, begin, toggle, lineAt, take }: ScribblesBeginParts,
): ScribblesPressParts {
  /* The gesture on what is selected ends where the pointer is let go: a click selects, a frame selects what it
     touches beside what is selected, and a move, a scaling or a turn is one command, during which the layer stays as
     it is until the document holds the change. A gesture the browser ends otherwise is given up. */
  const finish = (doing: Acting, event: PointerEvent, where: { x: number; y: number }): void => {
    if (event.type !== 'pointerup') {
      letGo();
      return;
    }
    acting.current = null;
    const [x, y] = onPlane(where.x, where.y);
    if (begins(doing)) {
      /* a click on a label or a memo types into that; anywhere else a label starts where it was clicked, and a memo
         in the box that was drawn. A label that was dragged from is none. */
      stretch();
      const on = doing.far ? undefined : under(current, x, y, CLICK / at.current.k);
      if (on?.type === 'text') {
        typeInto(on, { x: event.clientX, y: event.clientY });
      } else if (doing.kind === 'memo' || !doing.far) {
        begin(doing, x, y);
      }
      return;
    }
    if (doing.kind === 'band') {
      stretch();
      if (!doing.far) {
        if (doing.adds) {
          toggle(x, y);
        } else {
          /* a note that is selected is none of the objects the drawing knows, and is let go too */
          select([]);
        }
      } else {
        const within = touched(current, {
          x: Math.min(x, doing.x),
          y: Math.min(y, doing.y),
          width: Math.abs(x - doing.x),
          height: Math.abs(y - doing.y),
        }).map(object => object.id);
        if (!doing.adds) {
          select(within);
        } else if (within.length) {
          select(besides(selected, within));
        }
      }
      return;
    }
    if (ties(doing)) {
      const to = doing.far ? lineAt(doing, x, y) : null;
      if (!to) {
        tie(null);
        return;
      }
      if (doing.kind === 'join') {
        /* the line shows as it will be until the document holds it; one that was not written is gone. The pointer
           is over the shape the line ends on */
        tie(null);
        hover(to.on);
        const added = addLine({ objects: shown }, doing.from, to.line.to, line ?? {});
        const made = added.doc.objects[added.doc.objects.length - 1];
        if (!added.ids.length || made?.type !== 'line') {
          return;
        }
        const gone = (): void => {
          wait(list => list.filter(one => one !== made));
        };
        wait(list => [...list, made]);
        joined(doing.from, to.line.to, line ?? {}, made.id).then(written => {
          if (!written) {
            gone();
          }
        }, gone);
        return;
      }
      const { id } = doing.line;
      const { which } = doing.kind === 'end' ? doing : { which: 'to' as const };
      const [end, bend] = [to.line[which], to.line.bend];
      tie({ line: to.line, until: objects });
      const undone = (): void => {
        tie(null);
      };
      did(doing.kind === 'end' ? 'reconnect' : 'bend', [id], drawing =>
        doing.kind === 'end' ? setEnd(drawing, id, which, end) : setBend(drawing, id, bend),
      ).then(written => {
        if (!written) {
          undone();
        }
      }, undone);
      return;
    }
    if (!doing.far) {
      if (doing.kind === 'move') {
        select(doing.on ? [doing.on] : []);
      }
      return;
    }
    const { what, by } = changeOf(doing, x, y, event.shiftKey);
    lifting(now => now && { ...now, until: objects });
    const back = (): void => {
      placing.current = '';
      lifting(null);
    };
    did(what, doing.ids, by).then(written => {
      if (!written) {
        back();
      }
    }, back);
  };
  /* the pointers that are down start anew from where the surface is whenever one comes or goes */
  const restart = (pointers: Pointers): void => {
    gesture.current = pointers.size ? { from: at.current, began: new Map(pointers), now: pointers } : null;
    pan(pointers.size > 0);
  };
  const press = (event: PointerEvent): void => {
    /* the left button of a mouse and the one that moves the canvas, a finger and the tip of a pen */
    const moves = event.button !== 0 && event.button === moveButton();
    if (event.button !== 0 && !moves) {
      return;
    }
    event.preventDefault();
    if (moves) {
      const done = menuAfterPress(event);
      const from = { x: event.clientX, y: event.clientY };
      let far = false;
      const went = (moved: PointerEvent): void => {
        if (
          moved.pointerId === event.pointerId &&
          Math.hypot(moved.clientX - from.x, moved.clientY - from.y) >= CLICK
        ) {
          far = true;
        }
      };
      const ended = (gone: PointerEvent): void => {
        if (gone.pointerId !== event.pointerId) {
          return;
        }
        removeEventListener('pointermove', went, true);
        removeEventListener('pointerup', ended, true);
        removeEventListener('pointercancel', ended, true);
        done(far);
      };
      addEventListener('pointermove', went, true);
      addEventListener('pointerup', ended, true);
      addEventListener('pointercancel', ended, true);
    }
    const surface = event.currentTarget as SVGSVGElement;
    surface.focus();
    try {
      surface.setPointerCapture(event.pointerId);
    } catch (error) {
      /* a pointer the browser does not know is followed for as long as it is over the surface */ ignored(
        'knowledge-scribbles/use-scribbles',
      )(error);
    }
    const box = surface.getBoundingClientRect();
    const where = { x: event.clientX - box.left, y: event.clientY - box.top };
    /* a press beside the text that is typed leaves it, as the surface has the focus now, and is nothing more */
    if (typing) {
      return;
    }
    /* a second pointer while a stroke is drawn, or while what is selected is moved: that is given up, and the two
       zoom and move the surface */
    const drawing = pen.current;
    const doing = acting.current;
    const rubbing = rub.current;
    const busy = drawing ?? doing ?? rubbing;
    if (busy) {
      if (drawing) {
        giveUp();
      } else if (doing) {
        letGo();
      } else {
        giveUpRub();
      }
      restart(
        new Map([
          [busy.pointer, busy.at],
          [event.pointerId, where],
        ]),
      );
      return;
    }
    const alone = !gesture.current?.now.size && event.button === 0;
    if (alone && eraser && erases) {
      const began: Rubbing = {
        pointer: event.pointerId,
        at: where,
        runs: [{ path: [], radius: eraser.size / 2 / at.current.k }],
        left: shown,
        marks: new Set(),
        took: false,
      };
      rub.current = began;
      ringAt(where);
      if (rubTo(began, where, true)) {
        showRubbed(began);
      }
      return;
    }
    if (alone && draws) {
      pen.current = {
        pointer: event.pointerId,
        points: onPlane(where.x, where.y),
        times: [event.timeStamp],
        at: where,
      };
      follow();
      return;
    }
    if (alone && joins) {
      const [x, y] = onPlane(where.x, where.y);
      const from = endOn(shown, x, y, SNAP / at.current.k);
      acting.current = { pointer: event.pointerId, x, y, at: where, far: false, kind: 'join', from };
      return;
    }
    if (alone && types) {
      const [x, y] = onPlane(where.x, where.y);
      acting.current = { pointer: event.pointerId, x, y, at: where, far: false, kind: way === MEMO ? 'memo' : 'label' };
      return;
    }
    const selects = alone && way === SELECT && !space;
    if (selects && take(event, where)) {
      return;
    }
    clicked.current = selects ? { pointer: event.pointerId, ...where, adds: !locked && addsToSelection(event) } : null;
    const pointers: Pointers = new Map(gesture.current?.now);
    pointers.set(event.pointerId, where);
    restart(pointers);
  };
  return { finish, restart, press };
}
