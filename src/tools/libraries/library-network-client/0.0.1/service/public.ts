/* What the services of the network clients are made of: their calls, their agent functions, their checks, and what a
   connection is exchanged and logged with. */
import type { FindingChecks } from '../../../../../core/platform/service/statement';
import { isNetDocument } from '../document';
import { findingsOf } from '../format/findings';
import type { Protocol } from '../format/protocol';

export { clientCalls, type ClientService, type Exchange } from './calls/calls';
export { answerSaid } from './said';
export { closeTalks } from './talks';
export type { Suggestion } from '../format/protocol';
export { clientAgent } from './agent/agent';
export { bodyOf, noteOf, talked, MOST_HEARD, type Until } from './sockets';
export { judgingOf } from './judging';

/** What is wrong with a document, checked whenever its file changes: the service/checks of each tool. */
export const clientChecks =
  (protocol: Protocol): FindingChecks =>
  ({ document }) =>
    isNetDocument(document) ? findingsOf(protocol, document) : [];
