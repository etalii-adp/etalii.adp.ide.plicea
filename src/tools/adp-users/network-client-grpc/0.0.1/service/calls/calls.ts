/* What the page of the gRPC Client asks its service, and the agent too: to send a request, the last answers, the secrets
   of this person (the network client library). */
import { clientCalls } from '../../../../../libraries/library-network-client/0.0.1/backend/public';
import { form } from '../../disk/disk';
import { protocol } from '../../model/protocol';
import { tool } from '../../tool';
import { exchange, suggest } from '../exchange';

export const calls = clientCalls({ protocol, tool, form: form.text, exchange, suggest });
