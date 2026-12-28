/* What of a causal loop diagram another tool may use, on either side (etalii.adp spec 110, FR-027): its kind, which
   the visualization (knowledge-causal-loop-visualization) adds a way to show to, the shape of its document, and where
   its variables and arrows are drawn, the cycles its arrows make and what its scenarios make of it, which the
   visualization shows as the canvas does. */
import { agent } from './service/agent/agent';
import type { CausalLoopDocument } from './document';

export { kind } from './tool';
export type { CausalLoopDocument, CausalScenario, CausalScenarioValue, Inspection } from './document';
export { laidOut } from './client/layout';
export { loopState } from './client/loops';
/* the diagram as a scenario has it, and with everything any scenario adds, which the visualization lays out once */
export { effectiveOf } from './client/scenarios/scenarios';
export { everythingOf } from './client/scenarios/scenario-edits';
/* the text of a diagram's file as its document. It is here and not in a public.ts of service/, since a page loads what a tool
   says to the service as well, and no page lends that one */
export const readDiagram = (text: string): CausalLoopDocument => agent.read(text);
