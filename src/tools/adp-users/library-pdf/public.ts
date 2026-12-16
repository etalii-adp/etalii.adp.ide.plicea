/* What other tools may use of the PDF library on either side without loading it (etalii.adp spec 120, research R2):
   nothing yet but the size of a page, as plain data. client/public.ts writes the PDF. */

/* the size of a page of a PDF, in millimetres */
export interface PdfSize {
  readonly width: number;
  readonly height: number;
}
