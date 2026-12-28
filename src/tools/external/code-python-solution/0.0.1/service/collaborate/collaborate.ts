/* How a Python solution is shared by a collaboration (spec 102): as every text document is shared
   (src/core/storage/collaborate/text.ts), so that what one person changes in the designer reaches the others as the
   change of the TOML it is. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('code-python-solution', 'adp/code-python-solution@0.0.1', 'Python solution');
