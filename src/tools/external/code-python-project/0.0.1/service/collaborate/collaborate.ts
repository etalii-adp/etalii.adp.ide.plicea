/* How a Python project is shared by a collaboration (spec 102): as every text document is shared
   (src/tools/base/collaborate/0.0.1/service/text.ts), so that what one person changes in the designer reaches the others as the
   change of the TOML it is. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('code-python-project', 'adp/code-python-project@0.0.1', 'Python project');
