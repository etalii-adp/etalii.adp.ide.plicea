/* A Sankey diagram: a quantity that is kept as it moves, and how it divides and combines on its way, as revenue into
   profit and costs, energy from its sources to where it is used, or graduates by subject into work. Its question is not
   what is connected but how much goes each way: a bar is as tall as what passes through it and a band as thick as what
   it carries, on one scale, so that the proportions are read off the picture. The diagram knows nodes and flows and
   nothing else: what a node stands for, and what a value is counted in, is the document's own (its format, as
   "€{value}M" or "{value} TWh").

   The document is the Sankey diagram of the standalone host (etalii/sankey), with the same keys: a header
   `sankey: 1`, three keys of the whole diagram, and two lists, nodes and flows. It is written as YAML, in an .adp of
   its own (disk/disk.ts). Nothing in it is a position: every coordinate is worked out (client/layout.ts), and the one
   thing a person arranges is the order of the nodes within a column, which is their order in the list. Nodes and flows
   are known by their ids, which every one has from where it is made, so that a flow names its two nodes by them and
   the changes of several people are told apart while the diagram is shared (spec 102). */

import type { Noted } from '../../../../core/platform/notes/notes';

/* whose color a flow takes that states none: the node it leaves or the node it reaches */
export type FlowColor = 'source' | 'target';

export interface SankeyNode {
  id: string;
  /* what its label says; its id where it is empty */
  name: string;
  /* a word of the palette (format/operations.ts, PALETTE) or a color written as #rrggbb; gray where none */
  color?: string;
  /* a line shown under its value */
  note?: string;
  /* how its value is written, where it is not the diagram's */
  format?: string;
  /* the column it is drawn in, counted from 1; where none, the flows place it */
  column?: number;
  /* a few words of what it is, shown in the Properties */
  description?: string;
  link?: string | undefined;
}

export interface SankeyFlow {
  id: string;
  /* the node it leaves and the node it reaches, by their ids */
  from: string;
  to: string;
  /* how much flows; nothing where the document says nothing, which draws a hairline */
  value?: number;
  /* how much one step up or down changes its value; 1 where none */
  step?: number;
  /* its own color; where none, the color of the node the diagram's flow-color names */
  color?: string;
  description?: string;
}

export interface SankeyDocument extends Noted {
  /* the version of the form, 1 */
  sankey: number;
  /* how a value is written: {value} stands for the number, as in "€{value}M" */
  format?: string;
  'flow-color'?: FlowColor;
  /* how thick every bar and band is drawn, as a multiple of what they are drawn at; 1 where none */
  thickness?: number;
  nodes: SankeyNode[];
  flows: SankeyFlow[];
}
