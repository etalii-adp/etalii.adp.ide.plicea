/* What is wrong in the file of a WebSocket Client, checked on the service whenever the file changes: what keeps a request from
   being sent or a check from being held, and a password or a key that is written in the file. */
import { clientChecks } from '../../../../../libraries/library-network-client/0.0.1/public';
import { protocol } from '../../format/protocol';

export const checks = clientChecks(protocol);
