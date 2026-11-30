/* Diagram of causal loops: variables, what makes what go up (+) or down (-), late or at once, and the loops that
   makes. A variable is placed by its top left corner, a loop by the middle of its mark. */
export interface CausalVariable {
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
