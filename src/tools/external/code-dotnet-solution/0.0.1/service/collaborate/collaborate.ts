/* How a .NET solution is shared by a collaboration (spec 102): as every text document is shared
   (src/tools/base/collaborate/0.0.1/service/text.ts), so that what one person changes in the designer reaches the others as the
   splice of the XML it is, a project or a folder at a time. Nothing here reads a disk, draws, or knows a network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit =>
  kit.textForm('code-dotnet-solution', 'adp/code-dotnet-solution@0.0.1', '.NET solution');
