/* What a new SDG evaluation starts with: no document yet, which its page asks for, and nothing weighed. */
import type { SdgDocument } from '../document';

export const newExampleFile = (): SdgDocument => ({
  document: '',
  passages: [],
  verdicts: [],
  noConnection: [],
  linkedTargets: [],
  tensions: [],
});

/* What a new one starts with where the agent adds it: the same, since the agent names the document itself. */
export const newEmptyFile = newExampleFile;
