/* Diagram of causal loops: variables, what makes what go up (+) or down (-), late or at once, and the loops that
   makes. A variable is placed by its top left corner, a loop by the middle of its mark. A variable and a loop keep an id
   from their creation, by which a collaboration knows them (spec 102); a link names its variables by their place. A
   loop may say which cycle of the arrows it is (members): the ids of its variables in the order the arrows run, so that
   it can be told when the arrows no longer close it. */
export interface CausalVariable {
  id?: string;
  name: string;
  x: number;
  y: number;
  link?: string;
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
export interface CausalLoopDocument {
  variables: CausalVariable[];
  links: CausalLink[];
  loops: CausalLoop[];
}
