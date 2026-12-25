/* The question a person is asked before a language service that can run code of the project starts (etalii.adp spec
   126, FR-029): what trusting allows, in words, and the two answers. It is asked once for a project; the status of
   the language in the status bar offers the answer again. */

/** The id of the notice the question is asked in: one shows at a time. */
export const TRUST_NOTICE = 'language-trust';

/** The question, for the language that waits for the answer first. */
export const trustQuestion = (
  language: string,
): { readonly title: string; readonly text: string; readonly trust: string; readonly not: string } => ({
  title: 'Trust this project?',
  text: `The ${language} wants to start its language service, which can run code of this project on your computer, as its build scripts and what they load. Trust the project only where you know where it comes from. Trusting it lets the language services of this project start; your answer is kept on this computer, not in the project, and you can change it from the language's name in the status bar.`,
  trust: 'Trust Project',
  not: 'Not Now',
});
