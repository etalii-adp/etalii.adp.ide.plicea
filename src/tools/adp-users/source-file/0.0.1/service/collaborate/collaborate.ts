/* How a Source file is shared by a collaboration (spec 102): as its text, a run of lines up to a blank one an object of its own,
   so that two who type in two places keep both. A plain file of an area or a group that is
   shared is one of these too. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.sourceForm('source-file', 'adp/source-file@0.0.1', 'Source file');
