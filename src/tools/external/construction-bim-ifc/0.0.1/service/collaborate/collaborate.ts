/* How a BIM model is shared by a collaboration (spec 102): as its text, so two people change different elements at the
   same time, and each change is undone by who made it. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => ({
  ...kit.textForm('construction-bim-ifc', 'adp/construction-bim-ifc@0.0.1', 'BIM model'),
});
