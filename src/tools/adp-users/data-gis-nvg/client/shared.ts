/* NATO Vector Graphics data as its tool changes it: the text of its file (etalii.adp spec 117, FR-028), and an element
   as the map and the table name it, n. and its key (its uri, or @ and its place), with #n after it for one point of
   several. */
export interface NvgBox {
  text: string;
}
export const ELEMENT = 'n.';
export const keyOf = (element: string): string => element.slice(ELEMENT.length).replace(/#\d+$/, '');
