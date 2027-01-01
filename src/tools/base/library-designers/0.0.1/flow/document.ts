/* The document of the diagram of steps (etalii.adp spec 110, FR-025): steps on a grid, and the arrows between them by
   index, as a data pipeline and a release pipeline are. */
import type { Noted } from '../../../../../core/platform/notes/notes';

export const STEP_KINDS = [
  'Source',
  'Validate',
  'Transform',
  'Map',
  'Sink',
  'Stage',
  'Gate',
  'Deploy',
  'Test',
] as const;
export type StepKind = (typeof STEP_KINDS)[number];
/* a step that is marked as new, or as one with an error */
export const STEP_FLAGS = ['new', 'err'] as const;
export type StepFlag = (typeof STEP_FLAGS)[number];
/* A step, with the id Link gives it where it is linked with an item of another document, or that it was made with. What
   it does where it fails is said where somebody said it: nothing is made up for a step that says nothing. */
export interface Step {
  id?: string;
  n: string;
  t: StepKind;
  x: number;
  y: number;
  f?: StepFlag;
  about?: string;
  onError?: string;
  retries?: number;
  timeout?: string;
}
export type StepArrow = [from: number, to: number];
export interface FlowDocument extends Noted {
  nodes: Step[];
  edges: StepArrow[];
}
export const emptyFlow = (): FlowDocument => ({ nodes: [], edges: [] });
