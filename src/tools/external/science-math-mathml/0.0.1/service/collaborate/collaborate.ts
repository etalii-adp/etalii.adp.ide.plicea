/* How a sheet of mathematics is shared by a collaboration (spec 102; etalii.adp spec 121, FR-044): as every text
   document is shared (src/tools/base/collaborate/0.0.1/service/text.ts), so that what one person changes reaches the others as the
   splice of the MathML it is, a card's row at a time, and two people editing different cards merge. Nothing here reads
   a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('science-math-mathml', 'adp/science-math-mathml@0.0.1', 'Sheet of mathematics');
