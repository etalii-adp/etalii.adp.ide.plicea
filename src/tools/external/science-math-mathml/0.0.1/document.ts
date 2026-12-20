/* A sheet of mathematics, as its tool reads it: the text of its .mml file, as it is (MathML), which format/read.ts reads
   into its cards, steps and frames whenever it is shown or checked, and format/write.ts changes by splices of the rows
   of its cards, so that what a person or another program wrote around them stays as it was. */
export type MmlText = string;
/* the document as the designer changes it: the text of its file */
export interface MmlBox {
  text: string;
}
