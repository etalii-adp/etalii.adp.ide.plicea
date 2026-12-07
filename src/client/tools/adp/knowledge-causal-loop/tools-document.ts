/* Diagram of causal loops: variables, what makes what go up (+) or down (-), late or at once, and the loops that
   makes. A variable is placed by its top left corner, a loop by the middle of its mark. A variable and a loop keep an id
   from their creation, by which a collaboration knows them (spec 102); a link names its variables by their place. */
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
}
export interface CausalLoop {
  id?: string;
  name: string;
  type: 'R' | 'B';
  x: number;
  y: number;
}
export interface CausalLoopDocument {
  variables: CausalVariable[];
  links: CausalLink[];
  loops: CausalLoop[];
}
