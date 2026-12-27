/* What a page may use of mil-sym (etalii.adp spec 117, contracts/library-mil-sym.md): what a symbol is, its picture,
   the geometry of a tactical graphic and the symbols of a scheme, each loading the library the first time. Nothing
   outside this tool names a class of mil-sym-ts. */
export * from '../public';
export { anchorGuide, graphicShape, symbolInfo, type SymbolInfo, type SymbolPicture } from './draw';
export { graphicFigure, scaleAt, symbolPicture } from './graphic-figure';
export { symbolList } from './symbol-list';
export {
  countryChoices,
  countryLetterChoices,
  entityChoices,
  functionChoices,
  modifierChoices,
  symbolCatalogue,
  symbolKnown,
  type CatalogueSymbol,
  type GraphicShape,
  type Geometry,
} from './lookups';
