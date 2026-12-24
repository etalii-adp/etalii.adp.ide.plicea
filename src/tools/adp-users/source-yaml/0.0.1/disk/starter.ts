/* What a new YAML file starts with: where a person adds one, its name and a list, to show how one is written; where
   the agent adds one, a comment with its name alone, which it writes under itself. The name is written as JSON writes
   a text, which YAML reads as it is whatever it holds. */
export const newExampleFile = (name: string): string =>
  `name: ${JSON.stringify(name)}\ndescription: "What this file is for."\nitems: []\n`;

export const newEmptyFile = (name: string): string => `# ${name.replace(/[\r\n]+/g, ' ')}\n`;
