/* The public face of the PDF reader for both sides: the text of a page with its lines, paragraphs and sentences (text.ts),
   and reading the text of a whole file (read.ts), which the checks and the agent do wherever they run: in the program,
   and in the browser for the online version of Plicea. A page draws a file with client/public.ts. */
export * from './read';
export * from './text';
