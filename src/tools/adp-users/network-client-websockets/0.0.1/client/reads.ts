/* What keeps the WebSocket Client from reading a document: its requests, each with the fields of the protocol, and its
   variables. */
import { readsOf } from '../../../../libraries/library-network-client/0.0.1/client/public';
import { protocol } from '../model/protocol';

export const reads = readsOf(protocol);
