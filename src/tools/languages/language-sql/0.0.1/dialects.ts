/* The dialects of SQL a query is read as: the names a person picks one by in the settings of the SQL language, and
   writes in a comment on the first line of a query that is for another database than the others. */

/** The setting that says which dialect the queries of a project are in. */
export const DIALECT = 'dialect';
export const DEFAULT_DIALECT = 'postgresql';
export const DIALECTS = [
  ['postgresql', 'PostgreSQL'],
  ['mysql', 'MySQL'],
  ['trino', 'Trino'],
  ['spark', 'Spark SQL'],
  ['flink', 'Flink SQL'],
  ['hive', 'Hive'],
  ['impala', 'Impala'],
  ['standard', 'Standard SQL'],
] as const satisfies ReadonlyArray<readonly [string, string]>;
export type Dialect = (typeof DIALECTS)[number][0];

const known = (name: string | undefined): Dialect | undefined => DIALECTS.find(([one]) => one === name)?.[0];
const SAID = /^\s*(?:--|#)\s*dialect\s*:\s*([a-z]+)/i;

/** The dialect of a text: the one its first line names, or else the one that was chosen. */
export const dialectOf = (text: string, chosen: string | undefined): Dialect =>
  known(SAID.exec(text)?.[1]?.toLowerCase()) ?? known(chosen) ?? DEFAULT_DIALECT;
