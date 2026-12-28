/* What a new item of Switching plan starts with: a small document that shows what the tool is for where a person adds it, and
   an empty one where the agent adds it, to fill it itself. */
import { emptyDocument, type ToolDocument } from '../document';
import { addStep } from '../model/edits';

export const newExampleFile = (_name: string): ToolDocument => {
  const doc = emptyDocument();
  addStep(doc, 'Open the feeder breaker', 'Ask the control room first.', 'Substation Noord, bay 4');
  addStep(doc, 'Lock and tag the breaker', '', 'Substation Noord, bay 4');
  return doc;
};
export const newEmptyFile = (_name: string): ToolDocument => emptyDocument();
