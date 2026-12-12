/* Designer of hierarchical requirements: goals, what they need, and what that needs in turn */
export type RequirementState = 'Draft' | 'Approved' | 'Implemented' | 'Verified';
export type RequirementPriority = 'Must' | 'Should' | 'Could';
export interface Requirement {
  id: string;
  title: string;
  text?: string;
  state?: RequirementState;
  priority?: RequirementPriority;
  link?: string;
  children?: Requirement[];
}
export interface RequirementsDocument {
  requirements: Requirement[];
}
