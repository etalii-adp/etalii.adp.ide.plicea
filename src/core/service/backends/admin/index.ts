/* The admin backend: the storage of a page of the administration portal that the program on a person's own computer
   served (spec 101). The same wire as the workspace backend, to the storage the program has for that portal. The
   sign-in it carries is the administrator's, which local.ts keeps under a name of its own for such a page. */
import { session } from '../../../storage/local/session-kept';
import { Wire, type WireOptions } from '../common/wire/client';
import { webSocket } from '../hosted/web-socket';
import { storageAddress } from '../workspace';

/* where the program has the storage of its administration portal */
export const ADMIN_STORAGE = '/admin/storage';

export const admin = (options: Partial<WireOptions> = {}): Wire =>
  new Wire('admin', () => webSocket(storageAddress(location, ADMIN_STORAGE)), { session: session.get, ...options });
