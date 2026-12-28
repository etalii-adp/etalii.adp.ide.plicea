/* What a run knows of the language it follows. */

export interface Spelling {
  /* between the names of modules, types and what is in them */
  readonly between: string;
  /* a field of a type is made with those before it by their bare names, as in a class of Python */
  readonly fieldsByName?: boolean;
}
