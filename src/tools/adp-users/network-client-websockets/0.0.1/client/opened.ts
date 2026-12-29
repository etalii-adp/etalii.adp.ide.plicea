/* The page of the WebSocket client: the one every network client has, made of what its protocol says of itself. */
import { clientView } from '../../../../libraries/library-network-client/0.0.1/client/public';
import { protocol } from '../format/protocol';

export const view = clientView(protocol);
