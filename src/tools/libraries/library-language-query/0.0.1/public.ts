/* What the query languages share with the language tools that use them: how a tool says its language, what its worker is
   asked, and how the schema of a query is found. */
export type { QueryAsked, QueryDoes, QueryPosition } from './asked';
export { queryLanguage, type QueryLanguage } from './said';
export { schemaNear, type SchemaHost } from './schema';
