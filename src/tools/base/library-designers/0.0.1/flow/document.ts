/* The document of the diagram of steps (etalii.adp spec 110, FR-025): steps on a grid, and the arrows between them by
   index, as a data pipeline and a release pipeline are. */
export type StepType = 'Source' | 'Validate' | 'Transform' | 'Map' | 'Sink' | 'Stage' | 'Gate' | 'Deploy' | 'Test';
/* a step that is new and not committed, or one with an error */
export type StepFlag = 'new' | 'err';
export interface FlowDocument {
  /* a step, with the id Link gives it where it is linked with an item of another document */
  nodes: Array<{ id?: string; n: string; t: StepType; x: number; y: number; f?: StepFlag }>;
  edges: Array<[from: number, to: number]>;
}
