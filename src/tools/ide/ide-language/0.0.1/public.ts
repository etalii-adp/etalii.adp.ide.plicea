/* What a language tool shares with the IDE's part for languages (etalii.adp spec 126): it says its language
   (served.ts), and hands on the calls made for it here (calls.ts) as its service's own. The sessions with the
   language services, the protocol and what the editor shows are the IDE's, the same for every language. */
export {
  LANGUAGE,
  LANGUAGE_OFFERS,
  type LanguageAction,
  type LanguageAsking,
  type LanguageBuiltIn,
  type LanguageFinding,
  type LanguageFixing,
  type LanguageOffer,
  type LanguagePosition,
  type LanguageProgram,
  type LanguageReady,
  type LanguageSaid,
  type LanguageState,
  type LanguageStateOf,
  type LanguageTold,
  type LanguageTrust,
} from './served';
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
} from './service/calls/calls';
export { languageCalls } from './language-calls';
export { stateSaid, foundSaid } from './service/agent/functions';
export { languageDisposed, languageSessions } from './language-ways';
export { trustBy, trustAsAnswered } from './sessions/session-of';
export { clock, IDLE_MS, MOST_RESTARTS } from './sessions/sessions';
export { changedPiece } from './sessions/open-documents';
export { causeOf } from './sessions/program-session';
export { LspClient, Unanswered } from './sessions/lsp';
export {
  type Installable,
  installed,
  type InstallFile,
  installFileOf,
  installFolder,
  installOffer,
  type InstallSystem,
  sizeSaid,
} from './sessions/install';
export { languageFound, programFound, type ProgramSaid } from './sessions/program';
export { unpacked, type Unpack } from './sessions/unpack';
