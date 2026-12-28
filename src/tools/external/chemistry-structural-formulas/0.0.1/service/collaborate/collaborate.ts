/* How a structural formula is shared by a collaboration (spec 102): as every text document is shared
   (src/tools/base/collaborate/0.0.1/service/text.ts), so that what one person changes reaches the others as the splice of the CML
   it is, an atom or a bond at a time. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('chemistry-structural-formulas', 'adp/chemistry-structural-formulas@0.0.1', 'Structural formula');
