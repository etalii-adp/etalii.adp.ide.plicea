/* What the template flow.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { StepKind, FlowDocument } from './document';
import type { ToolHost, Item, DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';

/* the colour of each type of step */
export const TYPE_COLOURS: Record<StepKind, string> = {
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

export const { stepWidth, stepHeight, columnWidth, rowHeight, margin } = GRID;

/* picked is the step that was clicked, by its place, and pick gets the one that is */
/* how a tool draws the name of a step: as ide-links' item label, which this designer does not import, as a designer
   imports no tool; the name alone where the tool gives none */
export type NameLabel = (props: { host: ToolHost; item: Item; linkKey: string | undefined; name: string }) => VNode;

/* what Flow is drawn with (useFlow) */
export interface DrawnFlow {
  flow: DeepReadonly<FlowDocument>;
  placeX: (node: { x: number }) => number;
  placeY: (node: { y: number }) => number;
  width: number;
  height: number;
  host: ToolHost;
  Label: NameLabel | undefined;
  item: Item;
  called: string;
  picked: number;
  run: () => void;
  pick: (step: number) => void;
  unpick: () => void;
  menu: ((step: number, x: number, y: number) => void) | undefined;
  up: (() => void) | undefined;
}

/* what Flow shows and what its events do, worked out before it is drawn */
export function useFlow({
  host,
  label: Label,
  item,
  called,
  doc,
  picked,
  run,
  pick,
  unpick,
  menu,
  up,
}: {
  host: ToolHost;
  label?: NameLabel | undefined;
  item: Item;
  /* what an item of its kind is called */
  called: string;
  doc: DeepReadonly<FlowDocument> | null;
  picked: number;
  run: () => void;
  pick: (step: number) => void;
  /* selects no step: a click beside everything */
  unpick: () => void;
  /* the context menu of a step, at a place of the page */
  menu?: (step: number, x: number, y: number) => void;
  up: (() => void) | undefined;
}): DrawnFlow {
  const flow = doc ?? { nodes: [], edges: [] };
  const placeX = (node: { x: number }) => margin + node.x * columnWidth;
  const placeY = (node: { y: number }) => margin + node.y * rowHeight;
  const width = margin * 2 + stepWidth + Math.max(0, ...flow.nodes.map(node => node.x)) * columnWidth;
  const height = margin * 2 + stepHeight + Math.max(0, ...flow.nodes.map(node => node.y)) * rowHeight;
  return { flow, placeX, placeY, width, height, host, Label, item, called, picked, run, pick, unpick, menu, up };
}
