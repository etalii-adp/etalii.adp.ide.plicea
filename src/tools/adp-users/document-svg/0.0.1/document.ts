/* An SVG drawing, as its tool reads it: the text of its .svg file, as it is, which format/read.ts reads into its
   elements whenever it is shown or checked, and format/edit.ts changes by splices, so that what a person or another
   program wrote around them stays as it was. */
export type SvgText = string;
/* the document as the designer changes it: the text of its file */
export interface SvgBox {
  text: string;
}
