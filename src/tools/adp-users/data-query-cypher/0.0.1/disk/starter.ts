/* What a new Cypher query starts with: where a person adds one, a query that runs anywhere, to show how one is written; where
   the agent adds one, a comment with its name alone, which it writes the query under. */
const line = (name: string): string => name.replace(/[\r\n]+/g, ' ');

export const newExampleFile = (name: string): string => `// ${line(name)}\nMATCH (n)\nRETURN n\nLIMIT 10\n`;

export const newEmptyFile = (name: string): string => `// ${line(name)}\n`;
