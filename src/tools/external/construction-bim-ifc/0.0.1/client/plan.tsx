/* The plan of a storey: its elements as a floor plan has them, on a grid in metres, with the handles of what is
   selected and what is drawn or dragged at the moment. What a gesture does is in plan.ts. */
import { Fragment, type VNode } from 'preact';
import { PointerMark, SelectionFrame, ZoomBar } from '../../../../../core/client/common/tool/kit';
import { metres } from '../model/words';
import type { Drawn } from './floor';
import { usePlan, type PlanProps } from './plan';
import { pathOf } from './plan-parts';

const Shape = ({ one, on, by }: { one: Drawn; on?: boolean; by?: readonly [number, number] }): VNode => (
  <g
    class={`bim-${one.look}${on ? ' on' : ''}${by ? ' going' : ''}`}
    data-el={one.id}
    transform={by ? `translate(${by[0]} ${-by[1]})` : undefined}
  >
    <path class="bim-area" fill-rule="evenodd" d={one.rings.map(ring => pathOf(ring)).join('')} />
    {one.lines.map((line, index) => (
      <path key={index} class="bim-line" d={pathOf(line, false)} />
    ))}
  </g>
);

/* whether a room is large enough on the page for its label: seen from far off the labels would lie over each other */
const fits = ({ least, most }: Drawn, k: number): boolean =>
  (most[0] - least[0]) * k > 70 && (most[1] - least[1]) * k > 30;
/* what a room is called and how large it is: drawn over everything, since a stair or a desk stands on its middle */
const Label = ({ label, k }: { label: NonNullable<Drawn['label']>; k: number }): VNode => (
  <text class="bim-label" x={label.at[0]} y={-label.at[1]} font-size={12 / k} stroke-width={3 / k} text-anchor="middle">
    {label.said.map((said, index) => (
      <tspan key={index} x={label.at[0]} dy={index ? 15 / k : 0} class={index ? 'bim-small' : ''}>
        {said}
      </tspan>
    ))}
  </text>
);

/** The plan of the storey that shows. */
export const Plan = (props: PlanProps): VNode => {
  const plan = usePlan(props);
  const { view, grid, drawing, tool, band } = plan;
  const { k } = view;
  const { pointer, points } = drawing;
  return (
    <div
      class={`bim-plan${tool ? ' draws' : ''}`}
      ref={plan.room}
      data-ready={plan.size.width ? 'true' : undefined}
      onDblClick={plan.doubled}
      onContextMenu={plan.context}
    >
      <svg
        class="bim-paper"
        role="application"
        aria-label={`Plan of ${props.shown.item.name}`}
        data-k={k}
        data-x={view.x}
        data-y={view.y}
        onPointerDown={plan.pressed}
        onPointerMove={plan.moved}
        onPointerLeave={plan.left}
      >
        <defs>
          <pattern
            id="bim-grid"
            width={grid.strong}
            height={grid.strong}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${view.x} ${view.y}) scale(${k})`}
          >
            {Array.from({ length: Math.round(grid.strong / grid.step) }, (_one, step) => (
              <path
                key={step}
                class={step ? 'bim-thin' : 'bim-strong'}
                d={`M${step * grid.step} 0V${grid.strong}M0 ${step * grid.step}H${grid.strong}`}
                stroke-width={1 / k}
              />
            ))}
          </pattern>
        </defs>
        <rect class="bim-ground" width="100%" height="100%" fill="url(#bim-grid)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${k})`}>
          <path class="bim-origin" d={`M${-10 / k} 0H${10 / k}M0 ${-10 / k}V${10 / k}`} />
          <g class="bim-beneath">
            {plan.beneath.map(one => (
              <path key={one.id} fill-rule="evenodd" d={one.rings.map(ring => pathOf(ring)).join('')} />
            ))}
          </g>
          {plan.drawn.map(one => (
            <Shape
              key={one.id}
              one={one}
              on={plan.ids.has(one.id)}
              {...(plan.dragged && plan.ids.has(one.id) ? { by: plan.dragged } : {})}
            />
          ))}
          {plan.drawn.map(one => (one.label && fits(one, k) ? <Label key={one.id} label={one.label} k={k} /> : ''))}
          {plan.others.map(({ who, boxes }) =>
            boxes.map((box, index) => <SelectionFrame key={`${who.id}${index}`} who={who} box={box} k={k} />),
          )}
          {drawing.ghost ? <path class="bim-ghost" d={pathOf(drawing.ghost)} /> : ''}
          {points.length ? (
            <Fragment>
              {drawing.thick && pointer && points.at(-1) ? (
                <path
                  class="bim-ghost-wall"
                  stroke-width={drawing.thick}
                  d={pathOf([points.at(-1) ?? pointer, pointer], false)}
                />
              ) : (
                ''
              )}
              <path
                class={`bim-draft${drawing.closed ? ' closed' : ''}`}
                d={pathOf([...points, ...(pointer ? [pointer] : [])], drawing.closed)}
              />
              {points.map(([x, y], index) => (
                <circle key={index} class="bim-dot" cx={x} cy={-y} r={3 / k} />
              ))}
            </Fragment>
          ) : (
            ''
          )}
          {tool && pointer ? <circle class="bim-dot" cx={pointer[0]} cy={-pointer[1]} r={3.5 / k} /> : ''}
          {plan.handles.map(one => (
            <rect
              key={`${one.index}${one.makes ? 'm' : 'c'}`}
              class={`bim-handle${one.makes ? ' makes' : ''}`}
              data-handle={one.index}
              data-makes={one.makes}
              x={one.at[0] - (one.makes ? 3 : 4.5) / k}
              y={-one.at[1] - (one.makes ? 3 : 4.5) / k}
              width={(one.makes ? 6 : 9) / k}
              height={(one.makes ? 6 : 9) / k}
            >
              <title>{one.makes ? 'Drag to make a corner here' : 'Drag to move it'}</title>
            </rect>
          ))}
          {band ? (
            <rect
              class="bim-band"
              x={Math.min(band.from[0], band.to[0])}
              y={-Math.max(band.from[1], band.to[1])}
              width={Math.abs(band.from[0] - band.to[0])}
              height={Math.abs(band.from[1] - band.to[1])}
            />
          ) : (
            ''
          )}
          {plan.others.map(({ who }) => (
            <PointerMark key={who.id} who={who} k={k} />
          ))}
        </g>
      </svg>
      {tool ? (
        <div class="bim-tool">
          {tool.types.length ? (
            <label>
              Type{' '}
              <select
                class="in"
                aria-label="Type of what is drawn"
                value={tool.type}
                onChange={event => {
                  tool.choose(event.currentTarget.value);
                }}
              >
                <option value="">None</option>
                {tool.types.map(one => (
                  <option key={one.id} value={one.id}>
                    {one.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            ''
          )}
          <span>{tool.hint}</span>
          {tool.done ? (
            <button class="btn" onClick={tool.done}>
              Done
            </button>
          ) : (
            ''
          )}
        </div>
      ) : plan.empty ? (
        <p class="hint bim-start">
          Nothing is on this storey yet. Choose Wall in the Toolbox and click where it starts and where it ends.
        </p>
      ) : (
        ''
      )}
      <span class="bim-scale" title="How wide the squares of the grid are">
        {drawing.said || `${metres(grid.strong)} m`}
      </span>
      <ZoomBar
        id="bim"
        {...(plan.zoom.out ? { out: plan.zoom.out } : {})}
        {...(plan.zoom.into ? { into: plan.zoom.into } : {})}
        fit={plan.zoom.fit}
        fits="Show the whole storey"
      />
    </div>
  );
};
