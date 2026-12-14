/* NATO Vector Graphics data as its tool changes it: the text of its file (etalii.adp spec 117, FR-028), and an element
   as the map and the table name it, n. and its key (its uri, or @ and its place), with #n after it for one point of
   several. What else the parts of the tool share: the common symbols. */
export interface NvgBox {
  text: string;
}
export const ELEMENT = 'n.';
export const keyOf = (element: string): string => element.slice(ELEMENT.length).replace(/#\d+$/, '');

/* the symbols the Toolbox and the Properties offer at once (etalii.adp spec 117, FR-028): common units, friend and
   hostile, by their code as NVG writes it in each symbol set, APP-6B's letters and APP-6D's digits. Any other code of a
   scheme is typed or found in the Properties. */
export interface CommonSymbol {
  readonly id: string;
  readonly label: string;
  readonly codes: { readonly app6b: string; readonly app6d: string };
  readonly colour: string;
}
export const COMMON_SYMBOLS: readonly CommonSymbol[] = [
  {
    id: 'infantry',
    label: 'Infantry',
    codes: { app6b: 'app6b:SFGPUCI--------', app6d: 'app6d:10031000001211000000' },
    colour: 'blue',
  },
  {
    id: 'armour',
    label: 'Armour',
    codes: { app6b: 'app6b:SFGPUCA--------', app6d: 'app6d:10031000001205000000' },
    colour: 'blue',
  },
  {
    id: 'engineer',
    label: 'Engineer',
    codes: { app6b: 'app6b:SFGPUCE--------', app6d: 'app6d:10031000001407000000' },
    colour: 'blue',
  },
  {
    id: 'medical',
    label: 'Medical',
    codes: { app6b: 'app6b:SFGPUSM--------', app6d: 'app6d:10031000001613000000' },
    colour: 'blue',
  },
  {
    id: 'maintenance',
    label: 'Maintenance',
    codes: { app6b: 'app6b:SFGPUSX--------', app6d: 'app6d:10031000001611000000' },
    colour: 'blue',
  },
  {
    id: 'headquarters',
    label: 'Headquarters',
    codes: { app6b: 'app6b:SFGPUCI---A----', app6d: 'app6d:10031002001211000000' },
    colour: 'blue',
  },
  {
    id: 'hostile-infantry',
    label: 'Hostile infantry',
    codes: { app6b: 'app6b:SHGPUCI--------', app6d: 'app6d:10061000001211000000' },
    colour: 'red',
  },
  {
    id: 'hostile-armour',
    label: 'Hostile armour',
    codes: { app6b: 'app6b:SHGPUCA--------', app6d: 'app6d:10061000001205000000' },
    colour: 'red',
  },
];
/** The code of a common symbol in a symbol set (app6b or app6d), APP-6B for any other. */
export const commonCode = (one: CommonSymbol, set: string): string =>
  set === 'app6d' ? one.codes.app6d : one.codes.app6b;
/** The common symbol a code is, in either set. */
export const commonOf = (code: string): CommonSymbol | undefined =>
  COMMON_SYMBOLS.find(one => one.codes.app6b === code || one.codes.app6d === code);
