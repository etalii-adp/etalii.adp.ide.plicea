/* Diagram of causal loops: variables, what makes what go up (+) or down (-), late or at once, and the loops that
    makes. A variable is placed by its top left corner, a loop by the middle of its mark. A variable and a loop keep an id
    from their creation, by which a collaboration knows them (spec 102); a link names its variables by their place. A
    loop may say which cycle of the arrows it is (members): the ids of its variables in the order the arrows run, so that
    it can be told when the arrows no longer close it. A variable may say what is better for it (inspect), which its
    visualization colours it by, and the value an originating variable starts with (pressure), its external pressure.
    The diagram may hold scenarios: overwrites of the variables' own values, of which the one that is selected (scenario)
    says which the visualization shows; where none is selected, the diagram's own values are what they are. */
/* what is better for a variable, as its Inspection says: nothing in particular (neutral), more of it (full), less of
   it (empty), or a middle value (middle) */
export type Inspection = 'neutral' | 'full' | 'empty' | 'middle';
export interface CausalVariable {
  id?: string;
  name: string;
  x: number;
  y: number;
  link?: string;
  /* what is better for this variable, where the Inspection heatmap colours it by (none says neutral) */
  inspect?: Inspection;
  /* the value this variable starts with, 0 to 1, where it is an originating variable: its external pressure */
  pressure?: number;
}
export interface CausalLink {
  from: number;
  to: number;
  sign: '+' | '-';
  delay?: boolean;
  /* bent to the other side than the tool bends it by itself */
  flipped?: boolean;
}
export interface CausalLoop {
  id?: string;
  name: string;
  type: 'R' | 'B';
  x: number;
  y: number;
  members?: string[];
}
/* what a scenario overwrites of one variable: the value it starts with (pressureOf, 0 to 1) and the factor its
   outgoing influence is multiplied with (impact, 1 leaving it as it is) */
export interface CausalScenarioValue {
  /* the id of the variable the overwrites are of */
  variable: string;
  /* the value the variable starts with in the scenario, 0 to 1 */
  pressure?: number;
  /* the factor the variable's outgoing influence is multiplied with in the scenario */
  impact?: number;
}
/* a saying of the diagram: overwrites of the values its variables hold of themselves */
export interface CausalScenario {
  id?: string;
  name: string;
  values?: CausalScenarioValue[];
}
export interface CausalLoopDocument {
  variables: CausalVariable[];
  links: CausalLink[];
  loops: CausalLoop[];
  /* the scenarios of the diagram, and the id of the one that is selected ('' or none: None, where the diagram's own
     values are what a person changes) */
  scenarios?: CausalScenario[];
  scenario?: string;
}
