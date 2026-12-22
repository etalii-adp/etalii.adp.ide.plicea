/* A Markdown document, as its tool reads it: the text of its .md file, as it is (etalii.adp spec 107). */
export type MarkdownDocument = string;

/* the words of a heading, from what follows its #s: without the #s it may be closed with */
export const headingWords = (rest: string): string =>
  rest
    .trimEnd()
    .replace(/(?<!#)#+$/, '')
    .trimEnd();
