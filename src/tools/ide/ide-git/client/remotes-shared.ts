/* What remotes.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import { RemoteSetup, type GitRemote } from '../../../../core/client/common/tool/kit';

export type Part =
  | { is: 'list' }
  | { is: 'add'; setup: RemoteSetup }
  | { is: 'edit'; remote: GitRemote }
  | { is: 'remove'; remote: GitRemote };
