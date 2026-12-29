/* The frame around what is chosen, the ends of a line, and where it can be tied. */
import { type Frame, HANDLES } from '../../format/geometry/touched';
import type { VNode } from 'preact';
import { ANCHOR, useEnds, useFramed } from '../opened';
import { said } from '../../format/geometry/traced';
import { handleAt } from '../../format/geometry/erased';
import { DEFAULTS, type ScribblesLine, type ScribblesShape } from '../../document';
import { type Among, anchorsOf } from '../../format/geometry';

/* The frame of what is selected (research R13): around its box, as far from it as the line of a single stroke reaches
   and a little more, turned as the frame is, and as thin at every zoom. With handles it has eight that scale it, at
   its corners and the middles of its sides, and one over it that turns it, each as large at every zoom. */
export const Framed = (props: { frame: Frame; ids: string; reach: number; zoom: number; handles: boolean }): VNode => {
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
export const Ends = (props: { line: ScribblesLine; among: Among; zoom: number }): VNode => {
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
export const Anchors = ({
  shape,
  on,
  zoom,
}: {
  shape: ScribblesShape;
  on?: string | undefined;
  zoom: number;
}): VNode => (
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
