/* What remotes.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import { RemoteSetup, type GitRemote } from '../../../../core/client/common/tool/kit';
import { useState } from 'preact/hooks';

export type Part =
  | { is: 'list' }
  | { is: 'add'; setup: RemoteSetup }
  | { is: 'edit'; remote: GitRemote }
  | { is: 'remove'; remote: GitRemote };

/* what DefineRemote shows and what its events do, worked out before it is drawn */
export function useDefineRemote({ setup, name }: { setup: RemoteSetup; name: string }) {
  const [, redraw] = useState(0);
  return { redraw, setup, name };
}
