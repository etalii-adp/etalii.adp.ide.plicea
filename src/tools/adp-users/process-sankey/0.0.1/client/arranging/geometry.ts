/* The measures of a Sankey diagram, and what of it is laid out. */
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import type { SankeyDocument, SankeyFlow, SankeyNode } from '../../document';

export type Read = DeepReadonly<SankeyDocument>;
export type Node = DeepReadonly<SankeyNode>;
export type Flow = DeepReadonly<SankeyFlow>;

export const GEOMETRY = {
  /* a bar's width, the distance between the left edges of two columns, and the least room between two bars */
  width: 24,
  pitch: 280,
  gap: 36,
  /* how tall the fullest column is, at a thickness of 1 */
  base: 560,
  /* the least a bar and a band are drawn, so that one without a value still shows and can be picked */
  least: 6,
  thinnest: 1,
  /* the room left of the first column for its labels, right of the last for its, and above and below */
  left: 170,
  right: 190,
  top: 40,
  bottom: 48,
} as const;
export const PASSES = 24;

/* a bar as it is drawn, on the plane */
export interface Bar {
  /* its place among the nodes of the document */
  at: number;
  id: string;
  column: number;
  value: number;
  x: number;
  y: number;
  height: number;
}
/* a band as it is drawn: where its middle leaves its source and reaches its target, and how thick it is */
export interface Band {
  at: number;
  id: string;
  value: number;
  thickness: number;
  from: Bar;
  to: Bar;
  y0: number;
  y1: number;
  /* true where it runs back to a column at or before its source's */
  backward: boolean;
  d: string;
  /* where its label goes: the middle of the band */
  middle: { x: number; y: number };
}
