/* How a node and a band of a Sankey diagram look. */
import type { Read } from './diagram-group';
import type { Bar } from '../format/arranging/geometry';
import { flowPaint, formatted, labelOf, nodeFormat, nodeOf, paintOf } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

/* how a node is drawn: its colour, what its label says and on which side of its bar */
export function lookOf(
  doc: Read,
  bar: Bar,
): {
  readonly paint: string;
  readonly name: string;
  readonly value: string;
  readonly note: string;
  readonly side: 'left' | 'right';
  readonly tooltip: `${string}: ${string}${string}`;
} {
  const node = nth(doc.nodes, bar.at);
  const note = node.note ?? '';
  return {
    paint: paintOf(node.color),
    name: labelOf(node),
    value: formatted(nodeFormat(doc, node), bar.value),
    note,
    side: bar.column === 0 ? 'left' : 'right',
    tooltip: `${labelOf(node)}: ${formatted(nodeFormat(doc, node), bar.value)}${note ? ` (${note})` : ''}`,
  } as const;
}
/* what a band says where the pointer rests on it, and its colour */
export function bandLook(doc: Read, at: number): { paint: string; tooltip: string } {
  const flow = nth(doc.flows, at);
  return {
    paint: flowPaint(doc, flow),
    tooltip: `${labelOf(doc.nodes[nodeOf(doc, flow.from)])} → ${labelOf(doc.nodes[nodeOf(doc, flow.to)])}: ${formatted(doc.format, flow.value ?? 0)}`,
  };
}
