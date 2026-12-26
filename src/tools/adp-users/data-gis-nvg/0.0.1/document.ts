/* NATO Vector Graphics data, as its tool reads it: the text of its .nvg file, as it is (etalii.adp spec 117), which
   nvg/read.ts reads into its elements, with where each is, whenever it is shown or checked. */
export type NvgText = string;
export type { NvgDocument } from './format/read-nvg';
export type { NvgElement, NvgKind } from './format/read';
