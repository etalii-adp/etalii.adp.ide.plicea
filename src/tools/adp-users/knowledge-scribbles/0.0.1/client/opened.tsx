/* What a Scribbles document looks like: one surface without an edge, zoomed and moved as the canvas of a level is. The
   wheel zooms around the pointer, the buttons zoom and bring everything back in sight, and two fingers zoom and move
   it at once. Where the surface was left is of the window, by the id of the document: it is not in the document's
   file.

   What a drag with the left button does is the way to work that is chosen (ways.ts). With a pen it draws a
   stroke: one path that follows the pointer and is written to directly, from every place the browser has for the
   pointer, and one write of the document when the pointer is let go. With Select a click selects the object under
   it alone, with Shift or Ctrl held it adds the object or takes it out, and a drag from the empty surface draws a
   frame that selects what it touches, beside what is selected with Shift held. What is selected shows one frame
   with eight handles and one over it: a drag of the selection moves it, a handle scales it and the one over it
   turns it, on a layer of its own that is placed anew while nothing else is drawn again, and each is one write of
   the document when the pointer is let go. A drag from the empty surface of a document that cannot be changed
   moves the surface. The button that moves the canvas (the right one, or the middle one as the Canvas page of the
   Settings dialog says) moves the surface in every way, and so does a drag while Space is held; a right click that
   did not move opens the menu still. Which keys add to what is selected, whether a drag from the empty surface with
   Select chosen draws a frame or moves the surface, and what the wheel does are set there too (gestures.ts).

   With a connection line as the way a drag draws a line from where it starts to where it is let go: an end on a shape
   is on the anchor point of it that is nearest, and an end beside every shape is loose. The anchor points of the
   shape under the pointer show meanwhile. A line that is selected alone has a handle at each end, which puts that end
   elsewhere, and a curve one on its line, which bends it. The line shows as it would be while it is drawn or changed,
   and nothing else is drawn again. A line with an end on a shape that is moved, scaled or turned follows it while it
   is.

   With an eraser as the way its circle is under the pointer, as large on the screen at every zoom, and a drag
   erases: the stroke eraser marks every stroke its circle comes over, which go when the pointer is let go, and the
   area eraser takes what is under its circle as it goes. What one drag took is one write of the document.

   With a label as the way a click starts a text where it is, and with a memo a drag draws the box of one; a click on
   a label or a memo with either types into that. With Select a double click on a text, a shape or a line, or Enter
   while it is selected alone, types into it where it is drawn (objects.tsx): the browser edits it there, and
   nothing is written meanwhile. Escape, a press beside it and the focus going elsewhere leave it, and what it says
   then is one write of the document. A label is as large as it measures here (sizedBy): what is clicked, framed,
   scaled and turned is the label with that size, which is in no file. */
import type { VNode } from 'preact';
import { useMemo } from 'preact/hooks';
import {
  DEFAULTS,
  type ScribblesDocument,
  type ScribblesLine,
  type ScribblesObject,
  type ScribblesShape,
} from '../document';
import {
  amongOf,
  anchorsOf,
  boundsOf,
  dashesOf,
  handleAt,
  HANDLES,
  overlaid,
  said,
  shapeAt,
  sizedBy,
  under,
  type Among,
  type Frame,
} from './geometry';
import { Objects } from './objects.tsx';
import { colourOf, measure } from './objects';
import { MEMO, SELECT } from './ways';
import {
  GRID,
  LevelHead,
  ZOOM_STEP,
  ZoomBar,
  type Shown,
  type ToolHost,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  type Collaborator,
  keyScope,
} from '../../../../../core/client/common/tool/kit';
import { LinkIcon } from '../../../../ide/ide-links/0.0.1/client/public';
import { liveOf } from './live';
import {
  viewWith,
  type Left,
  LIMITS,
  type Pens,
  type Texts,
  type Selects,
  type Together,
  CLICK,
  ANCHOR,
  reachOf,
  useFramed,
  useEnds,
  useScribbles,
} from './opened';

/* The frame of what is selected (research R13): around its box, as far from it as the line of a single stroke reaches
   and a little more, turned as the frame is, and as thin at every zoom. With handles it has eight that scale it, at
   its corners and the middles of its sides, and one over it that turns it, each as large at every zoom. */
const Framed = (props: { frame: Frame; ids: string; reach: number; zoom: number; handles: boolean }): VNode => {
  const { box, midX, midY, side, over, frame, ids, zoom, handles } = useFramed(props);

  return (
    <g
      id="sc-frame"
      data-handles={handles ? '' : undefined}
      transform={frame.rotation ? `rotate(${said(frame.rotation)} ${said(midX)} ${said(midY)})` : undefined}
    >
      <rect
        class="sc-marked"
        data-marks={ids}
        x={said(box.x)}
        y={said(box.y)}
        width={said(box.width)}
        height={said(box.height)}
        rx={said(3 / zoom)}
      />
      {handles ? (
        <>
          <line class="sc-stem" x1={said(midX)} y1={said(box.y)} x2={said(midX)} y2={said(over)} />
          <circle class="sc-handle" data-handle="turn" cx={said(midX)} cy={said(over)} r={said(side * 0.6)} />
          {HANDLES.map(handle => {
            const [x, y] = handleAt({ ...box, rotation: 0 }, handle);
            return (
              <rect
                key={handle}
                class="sc-handle"
                data-handle={handle}
                x={said(x - side / 2)}
                y={said(y - side / 2)}
                width={said(side)}
                height={said(side)}
              />
            );
          })}
        </>
      ) : null}
    </g>
  );
};

/* The handles of a line that is selected alone (FR-021, FR-022): one at each end, where the end is now, and for a
   curve one on the middle of its line; each as large at every zoom. */
const Ends = (props: { line: ScribblesLine; among: Among; zoom: number }): VNode => {
  const { route, r, line } = useEnds(props);

  return (
    <g id="sc-ends" data-of={line.id}>
      {(line.route ?? DEFAULTS.route) === 'curve' ? (
        <circle class="sc-handle" data-handle="bend" cx={said(route.middle[0])} cy={said(route.middle[1])} r={r} />
      ) : null}
      <circle class="sc-handle" data-handle="from" cx={said(route.begin.x)} cy={said(route.begin.y)} r={r} />
      <circle class="sc-handle" data-handle="to" cx={said(route.end.x)} cy={said(route.end.y)} r={r} />
    </g>
  );
};

/* the anchor points of a shape, where they are now, each as large at every zoom: the one an end is on is marked */
const Anchors = ({ shape, on, zoom }: { shape: ScribblesShape; on?: string; zoom: number }): VNode => (
  <g id="sc-anchors" data-of={shape.id}>
    {anchorsOf(shape).map(anchor => (
      <circle
        key={anchor.id}
        class={`sc-anchor${anchor.id === on ? ' on' : ''}`}
        data-anchor={anchor.id}
        cx={said(anchor.x)}
        cy={said(anchor.y)}
        r={said(ANCHOR / zoom)}
      />
    ))}
  </g>
);

/* What the others are doing on the drawing (FR-014 to FR-016): the object each is drawing, faint, the frame of what
   each has selected, and each pointer with its name, in the colour of its avatar. */
const Others = ({
  others,
  objects,
  among,
  k,
}: {
  others: readonly Collaborator[];
  objects: readonly ScribblesObject[];
  among: Parameters<typeof Objects>[0]['among'];
  k: number;
}): VNode => (
  <g id="co-others">
    {others.map(who =>
      who.live ? (
        <g class="co-live" data-id={who.id}>
          <Objects objects={liveOf(who.live)} among={among} />
        </g>
      ) : null,
    )}
    {others.map(who => {
      const box = who.selection.length
        ? boundsOf(objects.filter(object => who.selection.includes(object.id)))
        : undefined;
      return box ? <SelectionFrame who={who} box={box} k={k} /> : null;
    })}
    {others.map(who => (
      <PointerMark who={who} k={k} />
    ))}
  </g>
);

export const Scribbles = (
  props: Shown<ScribblesDocument> & Left & Pens & Selects & Texts & Together & { host: ToolHost },
): VNode => {
  const {
    host,
    item,
    higher,
    locked,
    way,
    look,
    eraser,
    selected,
    asks,
    report,
    followOne,
    linked,
    together,
    room,
    live,
    lifted,
    band,
    ring,
    objects,
    panning,
    space,
    hold,
    waiting,
    at,
    trail,
    hover,
    typing,
    shift,
    select,
    spot,
    draws,
    joins,
    erases,
    types,
    whole,
    leave,
    zoom,
    now,
    current,
    marked,
    ids,
    lone,
    up,
    all,
    frame,
    tying,
    wiped,
    onPlane,
    ringAt,
    typeInto,
    press,
    move,
    release,
    keys,
    below,
    above,
    into,
    offers,
    faint,
    ringX,
    ringY,
    pens,
    wide,
  } = useScribbles(props);

  const drawing = useMemo(() => <Objects objects={below} among={all} typed={into} />, [below, all, into]);
  const fresh = useMemo(
    () =>
      typing?.fresh ? <Objects objects={sizedBy([typing.object], measure)} among={all} typed={typing.typed} /> : null,
    [typing, all],
  );
  const moving = useMemo(() => <Objects objects={above} among={all} />, [above, all]);
  /* the lines that follow the layer, as the change makes them now, between what is on the layer as it makes that */
  const follows = useMemo(() => {
    if (!up?.anew || !trail) {
      return null;
    }
    const lines = trail.filter(object => up.anew?.has(object.id));
    return <Objects objects={lines} among={overlaid(amongOf(trail), all)} />;
  }, [up, trail, all]);
  const framed =
    frame && !tying && !typing ? (
      <Framed
        frame={frame}
        ids={ids.join(' ')}
        reach={marked.length === 1 ? reachOf(marked[0] as ScribblesObject) : 0}
        zoom={now.k}
        handles={!up && !locked && way === SELECT && !lone}
      />
    ) : null;
  /* the handles of a line that is selected alone, and the anchor points of the shape an end of a line would be on */
  const ends =
    lone && !up && !tying && !typing && !locked && way === SELECT ? (
      <Ends line={lone} among={all} zoom={now.k} />
    ) : null;
  return (
    <div class="tool" ref={keyScope(keys)}>
      <div
        class={`sc${draws || joins || (types && way === MEMO) ? ' draw' : types ? ' write' : erases ? ' erase' : way === SELECT && !space ? ' select' : ''}${panning ? ' pan' : ''}`}
        id="sc"
        data-objects={objects.length}
        data-way={way}
        data-waiting={waiting.length}
        data-selected={ids.length}
        data-lifted={up ? '' : undefined}
        data-tied={tying ? '' : undefined}
        data-erasing={wiped ? '' : undefined}
        data-rubbed={wiped?.marks?.size || undefined}
        data-typing={typing ? typing.typed.id : undefined}
        /* the dots of the grid lie on the drawing, as those of the canvas of a level do */
        style={{
          backgroundSize: `${GRID * now.k}px ${GRID * now.k}px`,
          backgroundPosition: `${now.x}px ${now.y}px`,
        }}
      >
        <svg
          ref={room}
          class="sc-surface"
          id="sc-surface"
          tabIndex={0}
          aria-label={`${item.name}, a drawing`}
          onPointerDown={press}
          onPointerMove={event => {
            if (together) {
              const box = event.currentTarget.getBoundingClientRect();
              const [x, y] = onPlane(event.clientX - box.left, event.clientY - box.top);
              report({ pointer: { x, y } });
            }
            move(event);
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onKeyUp={event => {
            if (event.key === ' ') {
              hold(false);
            }
          }}
          onDblClick={event => {
            /* with Select chosen a double click on a text, a shape or a line types into it, with the caret where it
               was clicked (FR-034, FR-035); a shape that has no fill and says nothing yet also where nothing of it
               is drawn, within its box */
            if (locked || typing || way !== SELECT || space) {
              return;
            }
            const box = event.currentTarget.getBoundingClientRect();
            const [x, y] = onPlane(event.clientX - box.left, event.clientY - box.top);
            const on = under(current, x, y, CLICK / at.current.k) ?? shapeAt(current, x, y, 0);
            if (on && on.type !== 'stroke') {
              typeInto(on, { x: event.clientX, y: event.clientY });
            }
          }}
          onBlur={() => {
            hold(false);
          }}
          onPointerEnter={() => {
            shift.over(true);
          }}
          onPointerLeave={() => {
            shift.over(false);
            if (together) {
              report({ pointer: null });
            }
            hover(undefined);
            ringAt(null);
          }}
          onContextMenu={event => {
            /* the menu of the selection: with Select chosen an object under the pointer that is not selected is
               selected alone first, so the menu is of what the pointer is on */
            event.preventDefault();
            const box = event.currentTarget.getBoundingClientRect();
            const on =
              way === SELECT
                ? under(current, ...onPlane(event.clientX - box.left, event.clientY - box.top), CLICK / at.current.k)
                : undefined;
            if (on && !selected.includes(on.id)) {
              select([on.id]);
            }
            asks(event.clientX, event.clientY, on?.id);
          }}
        >
          {faint ? <style id="sc-faint">{faint}</style> : null}
          <g id="sc-plane" transform={`translate(${said(now.x)} ${said(now.y)}) scale(${now.k})`}>
            {drawing}
            {below.map(object =>
              object.type !== 'stroke' && object.type !== 'line' && linked.has(object.id) ? (
                <g
                  key={'lk.' + object.id}
                  class="sc-linked"
                  transform={`translate(${said(object.x + (object.width ?? 0))} ${said(object.y)}) scale(${1 / now.k})`}
                >
                  <foreignObject x="2" y="-18" width="16" height="16">
                    <LinkIcon
                      go={from => {
                        host.links.go(item, object.id, from);
                      }}
                    />
                  </foreignObject>
                </g>
              ) : null,
            )}
            {follows ? <g id="sc-trailing">{follows}</g> : null}
            {up ? (
              <g id="sc-lifted" ref={lifted}>
                {moving}
                {framed}
              </g>
            ) : (
              framed
            )}
            {tying ? (
              <g id="sc-tied">
                <Objects objects={[tying.line]} among={all} />
              </g>
            ) : null}
            {offers?.type === 'shape' ? (
              <Anchors shape={offers as ScribblesShape} on={tying?.anchor} zoom={now.k} />
            ) : null}
            {fresh ? <g id="sc-typing">{fresh}</g> : null}
            {ends}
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
            <rect ref={band} id="sc-band" class="sc-band" />
            {together ? <Others others={together.others} objects={current} among={all} k={now.k} /> : null}
            {erases && eraser ? (
              <circle
                ref={ring}
                id="sc-eraser"
                class="sc-eraser"
                data-size={eraser.size}
                cx={said(ringX)}
                cy={said(ringY)}
                r={said(eraser.size / 2 / now.k)}
                display={spot.current ? undefined : 'none'}
              />
            ) : null}
          </g>
        </svg>
        <LevelHead up={higher} />
        {together ? <PresenceRow presence={together} follow={followOne} /> : null}
        <ZoomBar
          id="sc"
          out={
            now.k > LIMITS.least
              ? () => {
                  zoom(1 / ZOOM_STEP);
                }
              : undefined
          }
          into={
            now.k < LIMITS.most
              ? () => {
                  zoom(ZOOM_STEP);
                }
              : undefined
          }
          fit={() => {
            leave(whole());
          }}
          says={`${Math.round(now.k * 100)}%`}
          fits="Show the whole drawing"
        />
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Scribbles });
