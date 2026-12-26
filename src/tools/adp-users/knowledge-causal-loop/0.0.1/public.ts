/* What of a causal loop diagram another tool may use, on either side (etalii.adp spec 110, FR-027): its kind, which
   the visualization (knowledge-causal-loop-visualization) adds a way to show to, the shape of its document, and where
   its variables and arrows are drawn, the cycles its arrows make and what its scenarios make of it, which the
   visualization shows as the canvas does. */
export { kind } from './tool';
export type { CausalLoopDocument, CausalScenario, CausalScenarioValue, Inspection } from './document';
export { laidOut } from './client/layout';
export { loopState } from './client/loops';
/* the diagram as a scenario has it, and with everything any scenario adds, which the visualization lays out once */
export { effectiveOf, everythingOf } from './client/scenarios';
