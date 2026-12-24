/* What a new JSON file starts with: where a person adds one, an object with its name and a list, to show how one is
   written; where the agent adds one, an empty object, which it fills itself. */
export const newExampleFile = (name: string): string =>
  JSON.stringify({ name, description: 'What this file is for.', items: [] }, null, 2) + '\n';

export const newEmptyFile = (): string => '{}\n';
