/* NATO Vector Graphics data as its tool changes it: the text of its file (etalii.adp spec 117, FR-028), and an element
   as the map and the table name it, n. and its key (its uri, or @ and its place), with #n after it for one point of
   several. What else the parts of the tool share: the common symbols. */
export interface NvgBox {
  text: string;
}
export const ELEMENT = 'n.';
export const keyOf = (element: string): string => element.slice(ELEMENT.length).replace(/#\d+$/, '');

/* the symbols the Toolbox and the Properties offer at once (etalii.adp spec 117, FR-028): common units and areas of
   APP-6D, friend and hostile, by their code as NVG writes it. Any other code of a scheme is typed in the Properties. */
export interface CommonSymbol {
  readonly id: string;
  readonly label: string;
  readonly code: string;
  readonly colour: string;
}
export const COMMON_SYMBOLS: readonly CommonSymbol[] = [
  { id: 'infantry', label: 'Infantry', code: 'app6d:10031000001211000000', colour: 'blue' },
  { id: 'armour', label: 'Armour', code: 'app6d:10031000001205000000', colour: 'blue' },
  { id: 'engineer', label: 'Engineer', code: 'app6d:10031000001407000000', colour: 'blue' },
  { id: 'medical', label: 'Medical', code: 'app6d:10031000001613000000', colour: 'blue' },
  { id: 'maintenance', label: 'Maintenance', code: 'app6d:10031000001611000000', colour: 'blue' },
  { id: 'command', label: 'Command and control', code: 'app6d:10031002001100000000', colour: 'blue' },
  { id: 'hostile-infantry', label: 'Hostile infantry', code: 'app6d:10061000001211000000', colour: 'red' },
  { id: 'hostile-armour', label: 'Hostile armour', code: 'app6d:10061000001205000000', colour: 'red' },
];
