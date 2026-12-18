/* What the template flow.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { StepType } from './document';
import type { ToolHost, Item } from '../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';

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

export const { stepWidth, stepHeight, columnWidth, rowHeight, margin } = GRID;

/* picked is the step that was clicked, by its place, and pick gets the one that is */
/* how a tool draws the name of a step: as ide-links' item label, which this designer does not import, as a designer
   imports no tool; the name alone where the tool gives none */
export type NameLabel = (props: { host: ToolHost; item: Item; linkKey: string | undefined; name: string }) => VNode;
