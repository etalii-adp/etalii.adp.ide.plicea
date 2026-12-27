/* The workspace backend: the storage of a page that the program on a person's own computer serves. Every call goes
   over one WebSocket to the address the page itself came from, and the hello carries the token of the sign-in. */
import { session } from '../../../storage/local/session-kept';
import { Wire, type WireOptions } from '../common/wire/client';
import { webSocket } from '../hosted/web-socket';

/* where the program has its storage, from the address of a page it served */
export const storageAddress = (page: { protocol: string; host: string }, path = '/storage'): string =>
  `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}${path}`;

export const workspace = (options: Partial<WireOptions> = {}): Wire =>
  new Wire('workspace', () => webSocket(storageAddress(location)), { session: session.get, ...options });
