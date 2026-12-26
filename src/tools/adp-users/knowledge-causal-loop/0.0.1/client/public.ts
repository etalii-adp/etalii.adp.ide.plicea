/* What of a causal loop diagram another tool's page may use (etalii.adp spec 110, FR-027): where its variables and
   arrows are drawn, the cycles its arrows make, and what its scenarios make of it, which its visualization (knowledge-causal-loop-visualization)
   shows as the canvas does. */
export { laidOut } from './layout';
export { cyclesOf, cycleName, loopState, typeOfCycle, type Cycle } from './loops';
/* the diagram as a scenario has it, and with everything any scenario adds, which the visualization lays out once */
export { effectiveOf } from './scenarios';
export { everythingOf } from './scenario-edits';
