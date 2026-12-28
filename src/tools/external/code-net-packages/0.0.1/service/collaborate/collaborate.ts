/* How a file of central package versions is shared by a collaboration (spec 102): as every text document is shared
   (src/core/storage/collaborate/text.ts), so that what one person changes in the designer reaches the others as the
   splice of the XML it is, a package at a time. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('code-net-packages', 'adp/code-net-packages@0.0.1', '.NET package management');
