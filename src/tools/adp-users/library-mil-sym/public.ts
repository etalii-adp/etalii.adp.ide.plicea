/* What other tools may use of mil-sym, on either side, without the library (etalii.adp spec 117,
   contracts/library-mil-sym.md): the schemes of symbol codes and the form of a code of each. What only a page may use,
   the names, pictures and graphics of symbols, is in client/public.ts. */
export {
  DEFAULT_SYMBOL_SET,
  drawnCode,
  isSymbolCode,
  schemeOf,
  schemes,
  SCHEMES,
  SYMBOL_SETS,
  type Scheme,
} from './symbols';
export {
  knownFunction,
  letterParts,
  numericParts,
  partOf,
  partsOf,
  withPart,
  type CodePart,
  type Option,
} from './codes';
/* the symbols Esri's table names, found by what they stand for (the agent's find_symbols of NATO Vector Graphics data) */
export { namedSymbols, type NamedSymbol } from './named';
/* the text modifiers of a symbol as fields of their own, and the date-time groups some of them hold */
export {
  dtgOf,
  localOf,
  MODIFIER_FIELDS,
  modifierField,
  modifierFieldsOf,
  MODIFIERS_ALWAYS,
  modifierRefused,
  type ModifierField,
  type ModifierInput,
} from './modifiers';
