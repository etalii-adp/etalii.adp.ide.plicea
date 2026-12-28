/* What the network clients may use of this library beside its page (client/public.ts) and the form of their file
   (disk/public.ts): the document they share, what a protocol says of itself, how an answer is held to its checks, what
   is wrong with a document and how it is shared, and what their services are made of. */
export {
  type Comparison,
  emptyDocument,
  isNetDocument,
  type Measure,
  type Message,
  MESSAGE_FORMS,
  type MessageForm,
  type NetDocument,
  type NetRequest,
  type Pair,
  type Rule,
  type Variable,
} from './document';
export {
  ALONE,
  AT,
  COMPARISONS,
  counts,
  type Field,
  type FieldForm,
  formSaid,
  isOf,
  NAMES_OF_COMPARISONS,
  NAMES_OF_MEASURES,
  parameterOf,
  type Protocol,
  type Suggestion,
  tabsOf,
  valueOf,
} from './format/protocol';
export { asText, bytesOf, dumped, fromBase64, fromHex, sizeSaid, timeSaid, toBase64, toHex } from './format/bytes';
export {
  type Answer,
  type AnswerBrief,
  type Body,
  type CookieSet,
  type Exchanged,
  headerOf,
  type Headers,
  type Judged,
  type Said,
  type Talk,
  type Times,
} from './format/answer';
export { judged, type Judging, ruleSaid, textIn, valueAt } from './format/rules';
export { filled, namesIn, variableNamed, withoutSecrets } from './format/variables';
export { findingsOf, type NetFinding, readsOf } from './format/findings';
export { addRequest, copyRequest, moveRequest, ruleOf, setField, setVariable } from './format/edits';
export { sharingOf, needsIds } from './format/sharing';
export {
  answerSaid,
  bodyOf,
  clientAgent,
  clientCalls,
  clientChecks,
  type ClientService,
  closeTalks,
  type Exchange,
  judgingOf,
  MOST_HEARD,
  noteOf,
  talked,
  type Until,
} from './backend/public';
