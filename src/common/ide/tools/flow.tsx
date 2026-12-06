/* What the diagram of a data pipeline or a release pipeline looks like: the steps on a grid, with the lines between
   them. */
import type { VNode } from 'preact';
import { ico } from '../../icons.tsx';
import { KINDS } from '../kinds';
import type { DeepReadonly, FlowDocument, Item, StepType } from '../types';
import { curve } from '../../tool/parts';
import { Arrow, LevelHead, Side, Surface } from './shared.tsx';

/* the colour of each type of step */
export const TYPE_COLOURS: Record<StepType, string> = {
  Source: 'teal',
  Validate: 'yellow',
  Transform: 'blue',
  Map: 'purple',
  Sink: 'green',
  Stage: 'blue',
  Gate: 'orange',
  Deploy: 'red',
  Test: 'green',
};
/* the grid of the diagram: how large a step is, how far the places are apart, and the margin around them */
export const GRID = { stepWidth: 160, stepHeight: 48, columnWidth: 200, rowHeight: 80, margin: 24 } as const;
const { stepWidth, stepHeight, columnWidth, rowHeight, margin } = GRID;

/* picked is the step that was clicked, by its place, and pick gets the one that is */
export const Flow = ({
  item,
  doc,
  picked,
  run,
  pick,
  up,
}: {
  item: Item;
  doc: DeepReadonly<FlowDocument> | null;
  picked: number;
  run: () => void;
  pick: (step: number) => void;
  up: (() => void) | undefined;
}): VNode => {
  const flow = doc ?? { nodes: [], edges: [] };
  const placeX = (node: { x: number }) => margin + node.x * columnWidth;
  const placeY = (node: { y: number }) => margin + node.y * rowHeight;
  const width = margin * 2 + stepWidth + Math.max(0, ...flow.nodes.map(node => node.x)) * columnWidth;
  const height = margin * 2 + stepHeight + Math.max(0, ...flow.nodes.map(node => node.y)) * rowHeight;
  return (
    <div class="tool">
      <Side>
        <button class="btn" id="f-run" onClick={run}>
          {ico('play', 'c-green')}Run
        </button>
      </Side>
      <div class="tbody">
        <LevelHead name={item.name} up={up} />
        <Surface of={item.id} plane>
          {flow.nodes.length ? (
            <div class="dg" style={`width:${width}px;height:${height}px`}>
              <svg>
                <Arrow />
                {flow.edges.map(([from, to]) => (
                  <path
                    marker-end="url(#ar)"
                    d={curve(
                      placeX(flow.nodes[from]) + stepWidth,
                      placeY(flow.nodes[from]) + stepHeight / 2,
                      placeX(flow.nodes[to]) - 2,
                      placeY(flow.nodes[to]) + stepHeight / 2,
                    )}
                  />
                ))}
              </svg>
              {flow.nodes.map((node, i) => (
                <button
                  class={'dn' + (node.f ? ' ' + node.f : '') + (i === picked ? ' on' : '')}
                  data-el={i}
                  style={`left:${placeX(node)}px;top:${placeY(node)}px;width:${stepWidth}px;height:${stepHeight}px`}
                  onClick={() => pick(i)}
                >
                  <small>
                    <span class={'sq c-' + TYPE_COLOURS[node.t]}></span>
                    {node.t}
                    {node.f === 'err' ? ico('error', 'c-red') : ''}
                  </small>
                  <span>{node.n}</span>
                </button>
              ))}
            </div>
          ) : (
            <div class="hint">{`This ${KINDS[item.kind].label.toLowerCase()} has no steps yet. Drag a step from the Toolbox to start.`}</div>
          )}
        </Surface>
      </div>
    </div>
  );
};
