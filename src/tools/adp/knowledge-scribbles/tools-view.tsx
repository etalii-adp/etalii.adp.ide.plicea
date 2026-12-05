/* What a Scribbles document looks like: one surface without an edge, zoomed and moved as the canvas of a level is. The
   wheel zooms around the pointer, the buttons zoom and bring everything back in sight, and two fingers zoom and move
   it at once. Where the surface was left is of the window, by the id of the document: it is not in the document's
   file.

   What a drag with the left button does is the way to work that is chosen (tools-ways.ts). With a pen it draws a
   stroke: one path that follows the pointer and is written to directly, from every place the browser has for the
   pointer, and one write of the document when the pointer is let go. With Select it moves the surface, and a click
   marks the stroke under it. The middle button moves the surface in every way, and so does a drag while Space is
   held. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Shown } from '../../../ide/tools/shared';
import { ZoomBar } from '../../../ide/tools/shared.tsx';
import { wheelFactor, zoomedAround, ZOOM_STEP, type PlaneView } from '../../../ide/zoom';
import type { ScribblesDocument, ScribblesStroke } from './tools-document';
import {
  boundsOf,
  dashesOf,
  fitted,
  PEN_LOOKS,
  said,
  smoothPath,
  toleranceAt,
  traced,
  under,
  widthsOf,
} from './tools-geometry';
import { colourOf, Objects, placed } from './tools-objects.tsx';
import { addStroke, type Drawn, type Look } from './tools-operations';
import { SELECT, WAY_KEYS, type Way } from './tools-ways';

/* how far a drawing zooms out and in: further both ways than a level, as what is drawn can be small and can be much */
const LIMITS = { least: 0.1, most: 8 } as const;
const NOTHING: ScribblesDocument['objects'] = [];

/* where the surface of a document was left, if it was, and what keeps where it is left now */
export interface Left {
  left: PlaneView | undefined;
  leave: (view: PlaneView) => void;
}

/* The way to work that is chosen, how its pen draws where it is one, and what is told: that a stroke was drawn, with
   the id it is shown under until the document holds it, which answers whether it was written; that a key chose
   another way; and that a key asked for a size wider or narrower. */
export interface Pens {
  way: Way;
  look: Required<Look> | null;
  drew: (drawn: Drawn, id: string) => Promise<boolean>;
  choose: (way: Way) => void;
  size: (by: 1 | -1) => void;
}
/* how far the pointer may move, in pixels of the screen, for a press and a release to be a click */
const CLICK = 4;

/* a pointer that is down on the surface, by its id: where it is */
type Pointers = Map<number, { x: number; y: number }>;
/* what the pointers that are down do to the view they started on: one moves it, two zoom and move it */
function moved(from: PlaneView, began: Pointers, now: Pointers): PlaneView {
  const [first, second] = [...began.keys()];
  const [a, b] = [began.get(first)!, now.get(first)!];
  if (second === undefined || !now.has(second)) return { k: from.k, x: from.x + b.x - a.x, y: from.y + b.y - a.y };
  const [c, d] = [began.get(second)!, now.get(second)!];
  const [wasX, wasY, isX, isY] = [(a.x + c.x) / 2, (a.y + c.y) / 2, (b.x + d.x) / 2, (b.y + d.y) / 2];
  const apart = Math.hypot(a.x - c.x, a.y - c.y) || 1;
  const zoomed = zoomedAround(from, Math.hypot(b.x - d.x, b.y - d.y) / apart, wasX, wasY, LIMITS);
  return { k: zoomed.k, x: zoomed.x + isX - wasX, y: zoomed.y + isY - wasY };
}

/* The stroke that is marked: a frame around its box, as far from it as its line reaches and a little more, turned as
   the stroke is, and as thin at every zoom. */
const Marked = ({ stroke, zoom }: { stroke: ScribblesStroke; zoom: number }): VNode => {
  const around =
    ((stroke.size ?? 2) * PEN_LOOKS[stroke.pen ?? 'pen'].times * Math.max(1, ...(stroke.widths ?? []))) / 2 + 4 / zoom;
  return (
    <rect
      class="sc-marked"
      data-marks={stroke.id}
      transform={placed(stroke)}
      x={said(-around)}
      y={said(-around)}
      width={said(stroke.width + 2 * around)}
      height={said(stroke.height + 2 * around)}
      rx={said(3 / zoom)}
    />
  );
};

export const Scribbles = ({
  item,
  doc,
  left,
  leave: left_,
  locked,
  picked,
  pick,
  way,
  look,
  drew,
  choose,
  size: sized,
}: Shown<ScribblesDocument> & Left & Pens): VNode => {
  const room = useRef<SVGSVGElement>(null);
  const live = useRef<SVGPathElement>(null);
  const objects = (doc?.objects ?? NOTHING) as ScribblesDocument['objects'];
  /* where the surface was left; a document that shows for the first time has everything in sight */
  const [view, show] = useState<PlaneView | null>(() => left ?? null);
  const [panning, pan] = useState(false);
  /* Space is held: a drag moves the surface and draws nothing */
  const [space, hold] = useState(false);
  /* the strokes that were drawn and that the document does not hold yet: they show as they will be */
  const [waiting, wait] = useState<readonly ScribblesStroke[]>([]);
  const at = useRef<PlaneView>({ x: 0, y: 0, k: 1 });
  const gesture = useRef<{ from: PlaneView; began: Pointers; now: Pointers } | null>(null);
  /* the stroke that is being drawn: its pointer, the places of the surface it was at and when, and where it is */
  const pen = useRef<{ pointer: number; points: number[]; times: number[]; at: { x: number; y: number } } | null>(null);
  /* a press with Select chosen that may become a click: its pointer and where it went down */
  const clicked = useRef<{ pointer: number; x: number; y: number } | null>(null);
  /* a pen draws where the document can be changed and Space is not held */
  const draws = !!look && !locked && !space;

  const size = (): { width: number; height: number } => {
    const box = room.current?.getBoundingClientRect();
    return { width: box?.width ?? 0, height: box?.height ?? 0 };
  };
  const whole = (): PlaneView => fitted(boundsOf(objects), size(), LIMITS);
  /* shows the surface as a person zoomed or moved it, and keeps that for the document */
  const leave = (to: PlaneView): void => {
    left_(to);
    show(to);
  };
  const zoom = (factor: number, x?: number, y?: number): void => {
    const { width, height } = size();
    leave(zoomedAround(at.current, factor, x ?? width / 2, y ?? height / 2, LIMITS));
  };

  useLayoutEffect(() => {
    if (!view) show(whole());
  }, []);
  /* the wheel is listened to by hand: a page may only keep the wheel from scrolling in a listener that says so */
  useEffect(() => {
    const surface = room.current;
    if (!surface) return;
    const wheel = (event: WheelEvent): void => {
      event.preventDefault();
      const box = surface.getBoundingClientRect();
      zoom(wheelFactor(event), event.clientX - box.left, event.clientY - box.top);
    };
    surface.addEventListener('wheel', wheel, { passive: false });
    return () => surface.removeEventListener('wheel', wheel);
  }, []);

  const now = view ?? { x: 0, y: 0, k: 1 };
  at.current = now;

  /* shows the stroke that is being drawn as far as it is, without drawing anything else again */
  const follow = (): void => live.current?.setAttribute('d', pen.current ? smoothPath(pen.current.points) : '');
  /* the stroke that was being drawn is not one */
  const giveUp = (): void => {
    pen.current = null;
    follow();
  };
  /* The stroke that was being drawn ends where it is: the places that its line needs are kept, at the zoom it was
     drawn at, and it shows as it will be until the document holds it. A stroke that was not written is gone. */
  const end = (): void => {
    const drawing = pen.current;
    giveUp();
    if (!drawing || !look) return;
    const { points, times } = drawing;
    const wide = look.pen === 'brush' ? widthsOf(points, times, at.current.k) : undefined;
    const drawn: Drawn = { ...look, ...traced(points, toleranceAt(at.current.k), wide) };
    const made = addStroke({ objects: [...objects, ...waiting] }, drawn).objects[objects.length + waiting.length];
    if (made?.type !== 'stroke') return;
    const gone = (): void => wait(list => list.filter(one => one !== made));
    wait(list => [...list, made]);
    drew(drawn, made.id).then(written => {
      if (!written) gone();
    }, gone);
  };
  /* what ends a stroke is the stroke as it is drawn now, whenever it is asked for */
  const ending = useRef(end);
  ending.current = end;
  /* a stroke ends where it is when the window loses the focus, and when the document is left */
  useEffect(() => {
    const lost = (): void => {
      if (pen.current) ending.current();
      hold(false);
    };
    addEventListener('blur', lost);
    return () => {
      removeEventListener('blur', lost);
      if (pen.current) ending.current();
    };
  }, []);
  /* a stroke the document holds by now is shown from the document */
  useEffect(() => {
    if (!waiting.length) return;
    const held = new Set(objects.map(object => object.id));
    if (waiting.some(stroke => held.has(stroke.id))) wait(list => list.filter(stroke => !held.has(stroke.id)));
  }, [objects]);
  /* what is drawn: the objects of the document, and over them the strokes it does not hold yet. A stroke that it holds
     by now is drawn from the document alone from that moment, and not once more until the list of those that wait
     is brought up to date */
  const shown = useMemo(() => {
    if (!waiting.length) return objects;
    const held = new Set(objects.map(object => object.id));
    const still = waiting.filter(stroke => !held.has(stroke.id));
    return still.length ? [...objects, ...still] : objects;
  }, [objects, waiting]);
  /* a place of the page's surface as a place of the drawing */
  const onPlane = (x: number, y: number): [number, number] => [
    (x - at.current.x) / at.current.k,
    (y - at.current.y) / at.current.k,
  ];

  /* the pointers that are down start anew from where the surface is whenever one comes or goes */
  const restart = (pointers: Pointers): void => {
    gesture.current = pointers.size ? { from: at.current, began: new Map(pointers), now: pointers } : null;
    pan(pointers.size > 0);
  };
  const press = (event: PointerEvent): void => {
    /* the left and the middle button of a mouse, a finger and the tip of a pen */
    if (event.button > 1) return;
    event.preventDefault();
    const surface = event.currentTarget as SVGSVGElement;
    surface.focus();
    try {
      surface.setPointerCapture(event.pointerId);
    } catch {
      /* a pointer the browser does not know is followed for as long as it is over the surface */
    }
    const box = surface.getBoundingClientRect();
    const where = { x: event.clientX - box.left, y: event.clientY - box.top };
    /* a second pointer while a stroke is drawn: the stroke is given up, and the two zoom and move the surface */
    const drawing = pen.current;
    if (drawing) {
      giveUp();
      restart(
        new Map([
          [drawing.pointer, drawing.at],
          [event.pointerId, where],
        ]),
      );
      return;
    }
    const alone = !gesture.current?.now.size && event.button === 0;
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
    clicked.current = alone && way === SELECT && !space ? { pointer: event.pointerId, ...where } : null;
    const pointers: Pointers = new Map(gesture.current?.now);
    pointers.set(event.pointerId, where);
    restart(pointers);
  };
  const move = (event: PointerEvent): void => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const drawing = pen.current;
    if (drawing?.pointer === event.pointerId) {
      /* every place the browser has for the pointer since the last one it told, so a fast line is no polygon */
      const between = event.getCoalescedEvents?.() ?? [];
      for (const one of between.length ? between : [event]) {
        drawing.at = { x: one.clientX - box.left, y: one.clientY - box.top };
        drawing.points.push(...onPlane(drawing.at.x, drawing.at.y));
        drawing.times.push(one.timeStamp);
      }
      follow();
      return;
    }
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) return;
    going.now.set(event.pointerId, { x: event.clientX - box.left, y: event.clientY - box.top });
    leave(moved(going.from, going.began, going.now));
  };
  const release = (event: PointerEvent): void => {
    if (pen.current?.pointer === event.pointerId) {
      end();
      return;
    }
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) return;
    /* a press and a release at one place with Select chosen mark the stroke under it, or none */
    const click = clicked.current;
    clicked.current = null;
    const is = going.now.get(event.pointerId)!;
    if (
      click?.pointer === event.pointerId &&
      event.type === 'pointerup' &&
      Math.hypot(is.x - click.x, is.y - click.y) < CLICK
    )
      pick(under(objects, ...onPlane(is.x, is.y), CLICK / at.current.k)?.id ?? '');
    const pointers: Pointers = new Map(going.now);
    pointers.delete(event.pointerId);
    restart(pointers);
  };
  /* the keys of the surface, while it has the focus: a way, a size, Space to move the surface, and Escape, which gives
     up the stroke that is being drawn, or marks nothing */
  const key = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const to = WAY_KEYS[event.key.toLowerCase()];
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat && !pen.current) hold(true);
    } else if (event.key === 'Escape') {
      if (pen.current) giveUp();
      else if (picked) pick('');
    } else if (locked) return;
    else if (to) {
      event.preventDefault();
      choose(to);
    } else if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      sized(event.key === ']' ? 1 : -1);
    }
  };

  const drawing = useMemo(() => <Objects objects={shown} />, [shown]);
  const marked = picked ? objects.find(object => object.id === picked) : undefined;
  /* the stroke that is being drawn shows as its pen draws; a brush as a line of its size until it is one */
  const pens = look ? PEN_LOOKS[look.pen] : null;
  const wide = look && pens ? look.size * pens.times : 0;
  return (
    <div class="tool">
      <div
        class={`sc${draws ? ' draw' : way === SELECT && !space ? ' select' : ''}${panning ? ' pan' : ''}`}
        id="sc"
        data-objects={objects.length}
        data-way={way}
        data-waiting={waiting.length}
      >
        <svg
          ref={room}
          class="sc-surface"
          id="sc-surface"
          tabIndex={0}
          aria-label={`${item.name}, a drawing`}
          onPointerDown={press}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onKeyDown={key}
          onKeyUp={event => {
            if (event.key === ' ') hold(false);
          }}
          onBlur={() => hold(false)}
        >
          <g id="sc-plane" transform={`translate(${said(now.x)} ${said(now.y)}) scale(${now.k})`}>
            {drawing}
            {marked?.type === 'stroke' ? <Marked stroke={marked} zoom={now.k} /> : null}
            <path
              ref={live}
              id="sc-live"
              fill="none"
              stroke={look ? colourOf(look.colour) : 'none'}
              stroke-width={wide}
              stroke-linecap={pens?.ends ?? 'round'}
              stroke-linejoin="round"
              stroke-dasharray={look && pens ? dashesOf(look.dash, wide, pens.ends ?? 'round') : undefined}
              opacity={pens?.opacity === undefined || pens.opacity === 1 ? undefined : pens.opacity}
            />
          </g>
        </svg>
        <ZoomBar
          id="sc"
          out={now.k > LIMITS.least ? () => zoom(1 / ZOOM_STEP) : undefined}
          into={now.k < LIMITS.most ? () => zoom(ZOOM_STEP) : undefined}
          fit={() => leave(whole())}
          says={`${Math.round(now.k * 100)}%`}
          fits="Show the whole drawing"
        />
      </div>
    </div>
  );
};
