/* How a Cypher query is shared by a collaboration (spec 102): as its text, a run of lines up to a blank one an object of its
   own, so that two who type in two places keep both. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';

export const form: Sharing = kit => kit.sourceForm('data-query-cypher', 'adp/data-query-cypher@0.0.1', 'Cypher query');
