/* What the WebSocket client offers the agent a person set: its requests in words, and the functions that change them. Sending
   one is a call of its service (service/calls/calls.ts). */
import { clientAgent } from '../../../../../libraries/library-network-client/0.0.1/public';
import { form } from '../../disk/disk';
import { protocol } from '../../format/protocol';

export const agent = clientAgent(protocol, form.text);
