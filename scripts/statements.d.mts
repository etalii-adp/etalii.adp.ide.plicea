/* The types of statements.mjs, for the test that holds it (test/unit/statements.test.ts). */
export interface Statement {
  index: number;
  word: 'import' | 'export';
  takes: string;
  module: string;
}
export function statementsIn(text: string): Statement[];
export function ofTypes(statement: Statement): boolean;
