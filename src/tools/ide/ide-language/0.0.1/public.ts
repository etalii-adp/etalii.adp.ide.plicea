/* What a language tool shares with the IDE's part for languages (etalii.adp spec 126): it says its language
   (served.ts), and hands on the calls made for it here (calls.ts) as its service's own. The sessions with the
   language services, the protocol and what the editor shows are the IDE's, the same for every language. */
export * from './served';
export * from './calls';
export { stateSaid, foundSaid } from './functions';
export {
  languageDisposed,
  languageSessions,
  trustBy,
  trustAsAnswered,
  clock,
  IDLE_MS,
  MOST_RESTARTS,
  changedPiece,
  causeOf,
} from './sessions';
export { LspClient, Unanswered } from './lsp';
export * from './install';
export * from './program';
export { unpacked, type Unpack } from './unpack';
