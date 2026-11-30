/* A language the code editor highlights a text as, as the tool of its files says it in the tools-language.ts of its
   folder. */
export interface Language {
  /* what the names of the files written in it end with */
  endings: readonly string[];
  /* its keywords, with a bar between them, and whether they are written in capitals as well */
  words: string;
  anyCase?: boolean;
  /* the comment a line ends with: what is before it, and the comment */
  comment: RegExp;
  /* whether the keys of settings are marked in it, as they are in a text of no language */
  keys?: boolean;
  /* what the bar of the editor calls a file by what its name ends with, where that is not that ending in capitals */
  called?: Readonly<Record<string, string>>;
}
