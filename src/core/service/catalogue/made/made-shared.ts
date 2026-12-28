/* What the parts of the catalogue's list share. */

/* what an element of a recipe starts with: the text of its file, as its template has it, and the tools added to it */
export interface ElementStart {
  readonly text: string | undefined;
  readonly tools: readonly string[];
  /* what its builds leave behind, as git's patterns */
  readonly ignores: readonly string[];
}

/** Where an element of a recipe is: the recipe's id, and the names of the elements it is in and its own. */
export const startPlace = (at: string, name: string): string => `${at}\n${name}`;
