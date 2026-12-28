/* What the canvas of a workflow is drawn with, and how a card of it is placed and marked. */
import { type Card, CARD } from './layout';
import type { useWorkflow } from './use-workflow';

/* what every part of a card says of itself: whether it is selected and what is wrong with it */
export const marksOf = (canvas: Canvas, element: string): string => {
  const finding = canvas.findingOf.get(element);
  return (canvas.selecting.on(element) ? ' on' : '') + (finding ? ` gha-${finding.severity}` : '');
};

export const placed = (card: Card): string =>
  `left:${card.x}px;top:${card.y}px;width:${CARD.width}px;height:${card.height}px`;

export type Canvas = ReturnType<typeof useWorkflow>;
