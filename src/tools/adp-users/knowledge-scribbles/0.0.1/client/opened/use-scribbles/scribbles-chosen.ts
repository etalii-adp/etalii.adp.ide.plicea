/* What is chosen on a Scribbles canvas: its frame, stretching it, and what the eraser takes. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { NOTHING, type Rubbing, type Tied, erasedBy } from '../../opened';
import { said } from '../../../format/geometry/traced';
import { rubbed, sizedBy } from '../../../format/geometry/erased';
import { measure } from '../../objects/letters';
import { type Among, amongOf } from '../../../format/geometry';
import { type Frame, frameOf } from '../../../format/geometry/touched';
import { nth } from '../../../../../../../core/platform/present';
import { eraseArea } from '../../../format/operations/move-and-erase';
import type { Eraser } from '../../ways';
import type { ScribblesDocument, ScribblesLine, ScribblesObject } from '../../../document';
import type { RefObject } from 'preact';
import type { ScribblesState } from './scribbles-kept';

/** What the other parts of the page take from here. */
export interface ScribblesChosen {
  readonly leaving: RefObject<(text: string, nowhere: boolean) => void>;
  readonly shown: ScribblesObject[];
  readonly onPlane: (x: number, y: number) => [number, number];
  readonly lone: ScribblesLine | null;
  readonly frame: Frame | undefined;
  readonly ids: string[];
  readonly current: ScribblesObject[];
  readonly all: Among;
  readonly stretch: (to?: readonly [number, number, number, number]) => void;
  readonly place: (placed: string) => void;
  readonly letGo: () => void;
  readonly giveUpRub: () => void;
  readonly ringAt: (where: { x: number; y: number } | null) => void;
  readonly rubTo: (doing: Rubbing, where: { x: number; y: number }, first?: boolean) => boolean;
  readonly showRubbed: (doing: Rubbing) => void;
  readonly endRub: () => void;
  readonly marked: ScribblesObject[];
  readonly tying: (Tied & { until?: ScribblesDocument['objects'] }) | null;
  readonly up: {
    ids: ReadonlySet<string>;
    anew?: ReadonlySet<string> | undefined;
    until?: ScribblesDocument['objects'];
  } | null;
  readonly wiped: {
    objects: ScribblesObject[];
    marks?: ReadonlySet<string> | undefined;
    until?: ScribblesDocument['objects'];
  } | null;
}

/* what it is handed */
interface ScribblesChosenGiven {
  readonly selected: readonly string[];
  readonly eraser: Eraser | null;
  readonly erased: (by: (doc: ScribblesDocument) => ScribblesDocument) => Promise<boolean>;
}

/** What is chosen on a Scribbles canvas: its frame, stretching it, and what the eraser takes. */
export function useScribblesChosen(
  { selected, eraser, erased }: ScribblesChosenGiven,
  {
    pen,
    ending,
    rub,
    wiping,
    hold,
    waiting,
    objects,
    wait,
    retold,
    retell,
    lift,
    lifting,
    lifted,
    placing,
    band,
    acting,
    tie,
    tied,
    erasing,
    erase,
    at,
    spot,
    ring,
  }: ScribblesState,
): ScribblesChosen {
  /* a stroke and an erasing end where they are when the window loses the focus, and when the document is left */
  useEffect(() => {
    const lost = (): void => {
      if (pen.current) {
        ending.current();
      }
      if (rub.current) {
        wiping.current();
      }
      hold(false);
    };
    addEventListener('blur', lost);
    return () => {
      removeEventListener('blur', lost);
      if (pen.current) {
        ending.current();
      }
      if (rub.current) {
        wiping.current();
      }
    };
  }, []);
  /* a stroke or a line the document holds by now is shown from the document */
  useEffect(() => {
    if (!waiting.length) {
      return;
    }
    const held = new Set(objects.map(object => object.id));
    if (waiting.some(one => held.has(one.id))) {
      wait(list => list.filter(one => !held.has(one.id)));
    }
  }, [objects]);
  /* what an object says since it was typed anew, until the document says it */
  const saying = retold?.until === objects ? retold : null;
  useEffect(() => {
    if (retold && retold.until !== objects) {
      retell(null);
    }
  }, [objects, retold]);
  /* the objects as they are now: the one that was typed anew as it says since */
  const current = useMemo(() => {
    if (!saying) {
      return objects;
    }
    const { id, object } = saying;
    return object ? objects.map(one => (one.id === id ? object : one)) : objects.filter(one => one.id !== id);
  }, [objects, saying]);
  /* what is selected, as the objects of it the document holds, in the document's order, and their frame */
  const chosen = selected.join(' ');
  const marked = useMemo(() => {
    if (!selected.length) {
      return NOTHING;
    }
    const has = new Set(selected);
    return current.filter(object => has.has(object.id));
  }, [current, chosen]);
  const ids = useMemo(() => marked.map(object => object.id), [marked]);
  /* a line that is selected alone: it has handles of its own */
  const [only, ...others] = marked;
  const lone = only?.type === 'line' && !others.length ? only : null;
  /* the layer there is now: none once the document is another than the one its change was made of */
  const up = lift && (!lift.until || lift.until === objects) ? lift : null;
  useEffect(() => {
    if (lift?.until && lift.until !== objects) {
      lifting(null);
    }
  }, [objects, lift]);
  /* a layer that is drawn for the first time is placed as far as the gesture is */
  useLayoutEffect(() => {
    lifted.current?.setAttribute('transform', placing.current);
  }, [up]);
  /* places the layer of the selection, without drawing anything again */
  const place = (placed: string): void => {
    placing.current = placed;
    lifted.current?.setAttribute('transform', placed);
  };
  /* shows the frame that is drawn to select with, between two places of the surface, or none */
  const stretch = (to?: readonly [number, number, number, number]): void => {
    const drawn = band.current;
    if (!drawn) {
      return;
    }
    const [x, y, width, height] = to ?? [0, 0, 0, 0];
    for (const [name, value] of Object.entries({ x, y, width, height })) {
      drawn.setAttribute(name, said(value));
    }
  };
  /* the gesture on what is selected is given up: the selection is where it was, and a line that was drawn is none */
  const letGo = (): void => {
    acting.current = null;
    placing.current = '';
    stretch();
    lifting(null);
    tie(null);
  };
  /* what is drawn: the objects of the document, and over them the strokes and the lines it does not hold yet. One
     that it holds by now is drawn from the document alone from that moment, and not once more until the list of
     those that wait is brought up to date */
  const shown = useMemo(() => {
    if (!waiting.length) {
      return current;
    }
    const has = new Set(current.map(object => object.id));
    const still = waiting.filter(one => !has.has(one.id));
    return still.length ? [...current, ...sizedBy(still, measure)] : current;
  }, [current, waiting]);
  /* what an end of a line may be on: everything that is drawn, by its id */
  const all = useMemo(() => amongOf(shown), [shown]);
  /* the frame of what is selected: a line where its route is now */
  const frame = useMemo(() => frameOf(marked, all), [marked, all]);
  /* the line that shows as it would be now: none once the document is another than the one its change was made of */
  const tying = tied && (!tied.until || tied.until === objects) ? tied : null;
  useEffect(() => {
    if (tied?.until && tied.until !== objects) {
      tie(null);
    }
  }, [objects, tied]);
  /* what shows of an erasing now: nothing once the document is another than the one its change was made of */
  const wiped = erasing && (!erasing.until || erasing.until === objects) ? erasing : null;
  useEffect(() => {
    if (erasing?.until && erasing.until !== objects) {
      erase(null);
    }
  }, [objects, erasing]);
  /* a place of the page's surface as a place of the drawing */
  const onPlane = (x: number, y: number): [number, number] => [
    (x - at.current.x) / at.current.k,
    (y - at.current.y) / at.current.k,
  ];
  /* puts the circle of the eraser where the pointer is, or out of sight where it is over the surface no more, without
     drawing anything again */
  const ringAt = (where: { x: number; y: number } | null): void => {
    spot.current = where;
    const circle = ring.current;
    if (!circle) {
      return;
    }
    if (!where) {
      circle.setAttribute('display', 'none');
      return;
    }
    const [x, y] = onPlane(where.x, where.y);
    circle.setAttribute('cx', said(x));
    circle.setAttribute('cy', said(y));
    circle.removeAttribute('display');
  };
  /* The eraser goes on to a place of the page's surface (FR-025, FR-026): its circle is dragged there from where it
     was, as large as it is now, and takes what it comes over on the way of what was left. A press takes what is under
     the circle where it stands. Only what changes is drawn again. */
  const rubTo = (doing: Rubbing, where: { x: number; y: number }, first = false): boolean => {
    if (!eraser) {
      return false;
    }
    const radius = eraser.size / 2 / at.current.k;
    const to = onPlane(where.x, where.y);
    const run = nth(doing.runs, doing.runs.length - 1);
    const from = first ? to : (run.path.slice(-2) as [number, number]);
    doing.at = where;
    if (first) {
      run.path.push(...to);
    } else if (run.radius === radius) {
      run.path.push(...to);
    } else {
      doing.runs.push({ path: [...from, ...to], radius });
    }
    const stretch = first ? to : [...from, ...to];
    if (eraser.whole) {
      const before = doing.marks.size;
      for (const object of doing.left) {
        if (object.type === 'stroke' && !doing.marks.has(object.id) && rubbed(object, stretch, radius)) {
          doing.marks.add(object.id);
        }
      }
      if (doing.marks.size === before) {
        return false;
      }
    } else {
      const left = eraseArea({ objects: doing.left }, stretch, radius).objects;
      if (left === doing.left) {
        return false;
      }
      doing.left = left;
    }
    doing.took = true;
    return true;
  };
  /* shows what the eraser that is dragged took so far */
  const showRubbed = (doing: Rubbing): void => {
    erase({ objects: doing.left, marks: doing.marks.size ? new Set(doing.marks) : undefined });
  };
  /* the erasing that was being done is none: the drawing is as it was */
  const giveUpRub = (): void => {
    rub.current = null;
    erase(null);
  };
  /* The erasing ends where it is: what one drag took is one command, during which the drawing shows without it until
     the document holds the change. A drag that took nothing writes nothing. */
  const endRub = (): void => {
    const doing = rub.current;
    rub.current = null;
    if (!doing || !eraser) {
      erase(null);
      return;
    }
    if (!doing.took) {
      erase(null);
      return;
    }
    const left = eraser.whole ? doing.left.filter(object => !doing.marks.has(object.id)) : doing.left;
    erase({ objects: left, until: objects });
    const back = (): void => {
      erase(null);
    };
    erased(erasedBy(eraser.whole, doing.runs)).then(written => {
      if (!written) {
        back();
      }
    }, back);
  };
  wiping.current = endRub;
  /* An object is typed into where it is drawn, with the caret at a place of the page or at the end of what it says;
     with the look a label or a memo that is new is written with, it is one the document does not hold yet. An object
     of the document is selected alone meanwhile, so the Properties show how what it says is written. */
  const leaving = useRef<(text: string, nowhere: boolean) => void>(() => undefined);
  return {
    leaving,
    shown,
    onPlane,
    lone,
    frame,
    ids,
    current,
    all,
    stretch,
    place,
    letGo,
    giveUpRub,
    ringAt,
    rubTo,
    showRubbed,
    endRub,
    marked,
    tying,
    up,
    wiped,
  };
}
