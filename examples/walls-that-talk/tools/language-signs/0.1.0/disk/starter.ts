/* What a new writing system starts with: no signs yet, and the two rules nearly every writing has a use for. */
import { emptyDocument, type ToolDocument } from '../document';
import { addRule } from '../model/edits';

const started = (name: string): ToolDocument => {
  const doc = { ...emptyDocument(), script: name };
  addRule(doc, { name: 'Dividers end a word', is: 'divider', about: 'What stands between two dividers is one word.' });
  addRule(doc, { name: 'Silent signs', is: 'silent', about: 'They show what kind of word it is, and are not said.' });
  return doc;
};
export const newExampleFile = started;
export const newEmptyFile = started;
