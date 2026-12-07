/* What the text of an item's stored form reads as, per tool. A backend writes these and a tool reads them; in this
   concept every one of them is JSON, except the text an editor shows as it is. The shape of what one tool keeps is in
   the tools-document.ts of its folder under src/client/tools/adp; here are the shapes several tools share, and with them
   every other. */

/* Diagram of a pipeline: steps on a grid, and the arrows between them by index */
export type StepType = 'Source' | 'Validate' | 'Transform' | 'Map' | 'Sink' | 'Stage' | 'Gate' | 'Deploy' | 'Test';
/* a step that is new and not committed, or one with an error */
export type StepFlag = 'new' | 'err';
export interface FlowDocument {
  nodes: { n: string; t: StepType; x: number; y: number; f?: StepFlag }[];
  edges: [from: number, to: number][];
}

/* Designer of form-based settings. One setting is its label, the control it gets and its value; a reference names an
   item and carries its id. */
export type FormField =
  | [label: string, type: 'sel' | 'text' | 'mono' | 'num' | 'area' | 'secret', value: string]
  | [label: string, type: 'ref', value: string, itemId: string]
  | [label: string, type: 'tog', value: boolean]
  | [label: string, type: 'chips', value: string[]];
export type FormSection = [title: string, fields: FormField[]];
export interface FormDocument {
  sections: FormSection[];
}

/* Designer of a test suite, an evaluation set or a validation procedure */
export type CheckRow = [what: string, result: 'Passed' | 'Failed' | 'Not run', owner: string];
export interface CheckDocument {
  rows: CheckRow[];
  /* when and where it last ran, in a few words */
  lastRun: string;
}

/* The tools that each keep a shape of their own. In a tool of knowledge management an element can name another item of
   the project, by its id (link): the element then leads to that item. */
export type * from '../client/tools/adp/tools-documents';
