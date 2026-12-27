/* A causal loop diagram as a shared document (spec 102, applied to the causal loop diagram): its variables, its loops
   and its links, each an object of its own, so that a change is the objects it adds, changes or takes away, and two
   participants that change two variables at once change two objects. A variable and a loop keep their id in the file
   (`id`), which is how they are known again in the document a person changed; a link is known by the variables it
   joins, so its id is theirs, and its file names them by their place in the list, as the tool's document does. The
   order of the variables is the order of their objects, which every participant keeps alike: a new one comes last.
   Nothing here draws. */
import type { Inspection } from '../../document';
import type { Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';

/* a variable, a link and a loop as the file holds them, as the causal loop diagram's own tool has them */
export interface LoopsVariable {
  id?: string;
  name: string;
  x: number;
  y: number;
  link?: string | undefined;
  inspect?: Inspection;
  pressure?: number;
}
export interface LoopsLink {
  from: number;
  to: number;
  sign: '+' | '-';
  delay?: boolean | undefined;
  flipped?: boolean | undefined;
}
export interface LoopsLoop {
  id?: string;
  name: string;
  type: 'R' | 'B';
  x: number;
  y: number;
  members?: string[] | undefined;
}
/* what a scenario overwrites of one variable, as the diagram's own tool has it */
export interface LoopsScenarioValue {
  variable: string;
  pressure?: number;
  impact?: number;
}
/* a variable, an arrow (by the ids of its variables) and a loop a scenario adds, takes away or says otherwise, as
   the diagram's own tool has them */
export interface LoopsScenarioVariable {
  id: string;
  added?: true;
  removed?: true;
  name?: string;
  x?: number;
  y?: number;
  link?: string;
  inspect?: Inspection;
}
export interface LoopsScenarioLink {
  from: string;
  to: string;
  added?: true;
  removed?: true;
  sign?: '+' | '-';
  delay?: boolean;
  flipped?: boolean;
}
export interface LoopsScenarioLoop {
  id: string;
  added?: true;
  removed?: true;
  name?: string;
  type?: 'R' | 'B';
  x?: number;
  y?: number;
  members?: string[];
}
/* what a scenario changes of the diagram, beside its values */
export interface LoopsScenarioChanges {
  variables?: LoopsScenarioVariable[] | undefined;
  links?: LoopsScenarioLink[] | undefined;
  loops?: LoopsScenarioLoop[] | undefined;
}
/* a scenario of the diagram, as the diagram's own tool has it */
export interface LoopsScenario extends LoopsScenarioChanges {
  id?: string;
  name: string;
  values?: LoopsScenarioValue[] | undefined;
}
export interface LoopsDocument {
  variables: LoopsVariable[];
  links: LoopsLink[];
  loops: LoopsLoop[];
  scenarios?: LoopsScenario[] | undefined;
  scenario?: string | undefined;
}

/* the objects of a shared causal loop diagram: a variable (v), a link between two variables (l) and a loop (o), whose
   type is called loop here, as Undo leaves a member called type alone, and a scenario of the diagram (s), of which at
   most one is said selected */
export type LoopsObject =
  | {
      id: string;
      t: 'v';
      name: string;
      x: number;
      y: number;
      link?: string;
      inspect?: Inspection;
      pressure?: number;
    }
  | { id: string; t: 'l'; from: string; to: string; sign: '+' | '-'; delay?: true; flipped?: true }
  | { id: string; t: 'o'; name: string; loop: 'R' | 'B'; x: number; y: number; members?: string[] }
  | ({ id: string; t: 's'; name: string; values?: LoopsScenarioValue[]; selected?: true } & LoopsScenarioChanges);
export type LoopsShared = Shared<LoopsObject>;
