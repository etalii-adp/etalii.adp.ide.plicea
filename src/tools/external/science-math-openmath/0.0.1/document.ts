/* A sheet of the OpenMath Designer, as its tool reads it: the text of its .omt file, as it is (the XML encoding of
   OpenMath), which format/sheet.ts reads into cards, steps and frames whenever it is shown or checked, and changes by
   splices, so that what a person or another program wrote around them stays as it was. */
export type OmtText = string;
/* the document as the designer changes it: the text of its file */
export interface OmtBox {
  text: string;
}
