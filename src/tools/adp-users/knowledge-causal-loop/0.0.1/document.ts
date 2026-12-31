/* Diagram of causal loops: variables, what makes what go up (+) or down (-), late or at once, and the loops that
    makes. A variable is placed by its top left corner, a loop by the middle of its mark. A variable and a loop keep an id
    from their creation, by which a collaboration knows them (spec 102); a link names its variables by their place. A
    loop may say which cycle of the arrows it is (members): the ids of its variables in the order the arrows run, so that
    it can be told when the arrows no longer close it. A variable may say what is better for it (inspect), which its
    visualization colors it by, and the value an originating variable starts with (pressure), its external pressure.
    The diagram may hold scenarios: what each changes of the diagram (None), of which the one that is selected
    (scenario) is what the tool and the visualization show, and what a person changes is kept as a change of it; where
    none is selected, the diagram itself is what a person changes. A scenario overwrites the pressure and the impact of
    variables, and adds or takes away variables, arrows and loops, or says an arrow's effect or delay otherwise; where
    variables and loops are, what they are called and how an arrow bends are the diagram's own in every scenario. */

import type { Noted } from '../../../../core/platform/notes/notes';

/* what is better for a variable, as its Inspection says: nothing in particular (neutral), more of it (full), less of
   it (empty), or a middle value (middle) */
export type Inspection = 'neutral' | 'full' | 'empty' | 'middle';
export interface CausalVariable {
  id?: string;
  name: string;
  x: number;
  y: number;
  link?: string | undefined;
  /* what is better for this variable, where the Inspection heatmap colors it by (none says neutral) */
  inspect?: Inspection;
  /* the value this variable starts with, 0 to 1, where it is an originating variable: its external pressure */
  pressure?: number;
  /* the factor its outgoing influence is multiplied with, as the selected scenario says: only in what the tool shows
     of a scenario (effectiveOf), never in the file, where a scenario's values hold it */
  impact?: number;
}
export interface CausalLink {
  from: number;
  to: number;
  sign: '+' | '-';
  delay?: boolean | undefined;
  /* bent to the other side than the tool bends it by itself */
  flipped?: boolean | undefined;
}
export interface CausalLoop {
  id?: string;
  name: string;
  type: 'R' | 'B';
  x: number;
  y: number;
  members?: string[] | undefined;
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
/* a variable a scenario adds (added, with all it is), or one of the diagram's it takes away (removed) */
export interface CausalScenarioVariable {
  id: string;
  added?: true;
  removed?: true;
  name?: string;
  x?: number;
  y?: number;
  link?: string;
  inspect?: Inspection;
}
/* an arrow, known by the ids of the variables it joins, that a scenario adds (added, with all it is), takes away
   (removed), or whose effect (sign) or delay it says otherwise than the diagram */
export interface CausalScenarioLink {
  from: string;
  to: string;
  added?: true;
  removed?: true;
  sign?: '+' | '-';
  delay?: boolean;
  flipped?: boolean;
}
/* a loop a scenario adds (added, with all it is), or one of the diagram's it takes away (removed) */
export interface CausalScenarioLoop {
  id: string;
  added?: true;
  removed?: true;
  name?: string;
  type?: 'R' | 'B';
  x?: number;
  y?: number;
  members?: string[];
}
/* a saying of the diagram: what it changes of the diagram, None */
export interface CausalScenario {
  id?: string;
  name: string;
  values?: CausalScenarioValue[] | undefined;
  variables?: CausalScenarioVariable[] | undefined;
  links?: CausalScenarioLink[] | undefined;
  loops?: CausalScenarioLoop[] | undefined;
}
export interface CausalLoopDocument extends Noted {
  variables: CausalVariable[];
  links: CausalLink[];
  loops: CausalLoop[];
  /* the scenarios of the diagram, and the id of the one that is selected ('' or none: None, where the diagram's own
     values are what a person changes) */
  scenarios?: CausalScenario[] | undefined;
  scenario?: string | undefined;
}
