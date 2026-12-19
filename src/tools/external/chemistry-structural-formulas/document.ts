/* A structural formula, as its tool reads it: the text of its .cml file, as it is (Chemical Markup Language), which
   format/read.ts reads into its molecules, atoms and bonds whenever it is shown or checked, and format/write.ts changes
   by splices, so that what a person or another program wrote around them stays as it was. */
export type CmlText = string;
/* the document as the designer changes it: the text of its file */
export interface CmlBox {
  text: string;
}
