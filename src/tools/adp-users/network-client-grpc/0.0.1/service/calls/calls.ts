/* What the page of the gRPC client asks its service, and the agent too: to send a request, the last answers, the secrets
   of this person (the network client library). */
import { clientCalls } from '../../../../../libraries/library-network-client/0.0.1/public';
import { form } from '../../disk/disk';
import { protocol } from '../../format/protocol';
import { tool } from '../../tool';
import { exchange, suggest } from './exchange';

export const calls = clientCalls({ protocol, tool, form: form.text, exchange, suggest });
