/* What a new CSS file starts with: where a person adds one, a rule with a custom property that another rule uses, to
   show how one is written; where the agent adds one, a comment with its name alone, which it writes under itself. */
const named = (name: string): string => name.replace(/\*\//g, '* /').replace(/[\r\n]+/g, ' ');

export const newExampleFile = (name: string): string =>
  `/* ${named(name)} */\n:root {\n  --accent: #2563eb;\n}\n\na {\n  color: var(--accent);\n}\n`;

export const newEmptyFile = (name: string): string => `/* ${named(name)} */\n`;
