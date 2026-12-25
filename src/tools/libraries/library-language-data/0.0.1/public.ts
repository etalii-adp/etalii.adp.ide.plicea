/* What the data languages share with the language tools that use them (etalii.adp spec 126): what their worker is
   asked and answers. The tools ask the worker itself, by this tool's folder, through the IDE's part for languages. */
export * from './asked';

/** The folder of this tool, by which its worker is asked. */
export const DATA_LANGUAGES = 'library-language-data';
