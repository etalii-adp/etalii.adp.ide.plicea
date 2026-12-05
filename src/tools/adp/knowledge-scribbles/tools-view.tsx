/* What a Scribbles document looks like: one surface without an edge, zoomed and moved as the canvas of a level is. The
   wheel zooms around the pointer, the buttons zoom and bring everything back in sight, a drag moves the surface, and
   two fingers zoom and move it at once. Where the surface was left is of the window, by the id of the document: it is
   not in the document's file. */
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Shown } from '../../../ide/tools/shared';
import { ZoomBar } from '../../../ide/tools/shared.tsx';
import { wheelFactor, zoomedAround, ZOOM_STEP, type PlaneView } from '../../../ide/zoom';
import type { ScribblesDocument } from './tools-document';
import { boundsOf, fitted, said } from './tools-geometry';
import { Objects } from './tools-objects.tsx';

/* how far a drawing zooms out and in: further both ways than a level, as what is drawn can be small and can be much */
const LIMITS = { least: 0.1, most: 8 } as const;
const NOTHING: ScribblesDocument['objects'] = [];

/* where the surface of a document was left, if it was, and what keeps where it is left now */
export interface Left {
  left: PlaneView | undefined;
  leave: (view: PlaneView) => void;
}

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

export const Scribbles = ({ item, doc, left, leave: kept }: Shown<ScribblesDocument> & Left): VNode => {
  const room = useRef<SVGSVGElement>(null);
  const objects = doc?.objects ?? NOTHING;
  /* where the surface was left; a document that shows for the first time has everything in sight */
  const [view, show] = useState<PlaneView | null>(() => left ?? null);
  const [panning, pan] = useState(false);
  const at = useRef<PlaneView>({ x: 0, y: 0, k: 1 });
  const gesture = useRef<{ from: PlaneView; began: Pointers; now: Pointers } | null>(null);

  const size = (): { width: number; height: number } => {
    const box = room.current?.getBoundingClientRect();
    return { width: box?.width ?? 0, height: box?.height ?? 0 };
  };
  const whole = (): PlaneView => fitted(boundsOf(objects), size(), LIMITS);
  /* shows the surface as a person zoomed or moved it, and keeps that for the document */
  const leave = (to: PlaneView): void => {
    kept(to);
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
    const pointers: Pointers = new Map(gesture.current?.now);
    pointers.set(event.pointerId, { x: event.clientX - box.left, y: event.clientY - box.top });
    restart(pointers);
  };
  const move = (event: PointerEvent): void => {
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) return;
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    going.now.set(event.pointerId, { x: event.clientX - box.left, y: event.clientY - box.top });
    leave(moved(going.from, going.began, going.now));
  };
  const release = (event: PointerEvent): void => {
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) return;
    const pointers: Pointers = new Map(going.now);
    pointers.delete(event.pointerId);
    restart(pointers);
  };

  const drawing = useMemo(() => <Objects objects={objects} />, [objects]);
  return (
    <div class="tool">
      <div class={`sc${panning ? ' pan' : ''}`} id="sc" data-objects={objects.length}>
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
        >
          <g id="sc-plane" transform={`translate(${said(now.x)} ${said(now.y)}) scale(${now.k})`}>
            {drawing}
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
