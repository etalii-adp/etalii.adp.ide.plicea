/* The hosted backend: every call goes as an encoded envelope over one WebSocket to a service that is hosted somewhere,
   and comes back as one. The hello carries the token of the sign-in, as the program's does, so a page that is gone to
   next is still signed in. */
import { session } from '../../../storage/local/session-kept';
import { Wire, type WireOptions } from '../common/wire/client';
import { webSocket } from './web-socket';

/* by the address of the service's WebSocket */
export const hosted = (url: string, options: Partial<WireOptions> = {}): Wire =>
  new Wire('hosted', () => webSocket(url), { session: session.get, ...options });
