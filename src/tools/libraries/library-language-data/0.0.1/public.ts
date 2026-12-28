/* What the data languages share with the language tools that use them (etalii.adp spec 126): what their worker is
   asked and answers, and how the schema a text names is found. The tools ask the worker itself, by this tool's folder, through the IDE's part for languages. */
export {
  type DataAsked,
  type DataDescribed,
  type DataFinding,
  type DataForm,
  type DataOf,
  type DataOffered,
  type DataPosition,
  type DataRange,
  type DataSchemas,
  MOST_FINDINGS,
  MOST_OFFERED,
} from './asked';
export { dataAsked, FETCH_SCHEMAS, forgetFetched, type DataHost } from './tool-asked';
export { besideAddress, heldTo, knownSchemas, schemaNamed, type Held, type SchemaReach } from './named';

/** The folder of this tool, by which its worker is asked. */
export const DATA_LANGUAGES = 'library-language-data';
