/* What a language tool shares with the IDE's part for languages (etalii.adp spec 126): it says its language
   (served.ts), and hands on the calls made for it here (calls.ts) as its service's own. The sessions with the
   language services, the protocol and what the editor shows are the IDE's, the same for every language. */
export * from './served';
export { MOST_TEXT } from './call-shapes';
export {
  type LanguagePlace,
  type LanguageDescribed,
  type LanguageCompleted,
  MOST_ITEMS,
  MOST_PLACES,
  type LanguageRenamed,
  MOST_RENAMED,
  type LanguageFix,
  type LanguageFixes,
  MOST_FIXES,
  type LanguageMark,
} from './calls';
export { languageCalls } from './language-calls';
export { stateSaid, foundSaid } from './functions';
export { languageDisposed, languageSessions } from './language-ways';
export { trustBy, trustAsAnswered } from './session-of';
export { clock, IDLE_MS, MOST_RESTARTS } from './sessions';
export { changedPiece } from './open-documents';
export { causeOf } from './program-session';
export { LspClient, Unanswered } from './lsp';
export * from './install';
export * from './program';
export { unpacked, type Unpack } from './unpack';
