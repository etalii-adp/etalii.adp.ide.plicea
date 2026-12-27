/* What changes a Wardley map beyond one of its keys, as the canvas, the Properties and the agent do it. */
import type { WardleyDocument } from '../document';
import { nth } from '../../../../../core/platform/present';

/* the stages of evolution, each a quarter of the way */
export const STAGES = ['Genesis', 'Custom built', 'Product and rental', 'Commodity and utility'];

export const stageOf = (evolution: number): string => nth(STAGES, Math.min(3, Math.max(0, Math.floor(evolution * 4))));

/* takes a component away, with what it needs and what needs it; the places of the others after it move up */
export function removeComponent(doc: WardleyDocument, at: number): void {
  doc.components.splice(at, 1);
  doc.needs = doc.needs
    .filter(need => need[0] !== at && need[1] !== at)
    .map(need => [need[0] - (need[0] > at ? 1 : 0), need[1] - (need[1] > at ? 1 : 0)]);
}
