/* The page of the WebSocket Client: the one every network client has, made of what its protocol says of itself. */
import { clientView } from '../../../../libraries/library-network-client/0.0.1/client/public';
import { protocol } from '../model/protocol';

export const view = clientView(protocol);
