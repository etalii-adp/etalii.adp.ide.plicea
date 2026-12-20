/* What a new Claude project item starts with: a line that says what the file is, and no project, so that it shows
   nothing until one is chosen in the Properties. */
export const newExampleFile = (_name: string): string =>
  "# A Claude project, shown by Plicea's Claude Project Viewer: project is the id of the project it shows, chosen in the Properties.\n";

/* what a new one starts with where the agent adds it: no project either way */
export const newEmptyFile = newExampleFile;
