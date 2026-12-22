/* A PDF document: which PDF file of the project it shows, and the passages of it that are marked. The PDF file itself is
   never changed: what is marked is kept here, beside it. A passage is kept as what it says and a little of what stands
   around it, so it is found again in a newer edition of the file where the text moved, and has an id from where it is
   made, by which it is linked with items of other documents. */

export type PassageKind = 'sentence' | 'paragraph' | 'text';
export const PASSAGE_KINDS: readonly PassageKind[] = ['sentence', 'paragraph', 'text'];

export interface Passage {
  id: string;
  /* what it is called, here and in every document it is linked with */
  name: string;
  /* the page it was marked on, counted from 1 */
  page: number;
  /* what it says */
  quote: string;
  /* a little of what stands before and after it, which tells it from another place that says the same */
  before?: string;
  after?: string;
  kind: PassageKind;
}

export interface PdfDocument {
  /* the PDF file by its path from the folder this document is in; empty until one is chosen */
  pdf: string;
  passages: Passage[];
}
