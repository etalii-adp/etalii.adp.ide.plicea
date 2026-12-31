/* What other tools may use of the library of the project structures, on either side: what a language says of itself
   (language.ts), what its reader of source is made of (source.ts), the document with what a person does to it, the figures
   and the design patterns, and what the service statements of a tool are made of: its agent functions, its checks, how
   it is shared, and what Link lists. */
export {
  baseOf,
  before,
  closed,
  closedAny,
  folderOf,
  FORMS,
  isTypeForm,
  lineAt,
  moduleNamed,
  parted,
  pastSpace,
  shortName,
  type SourceDeclaration,
  type TypeForm,
} from './source';
export { isSourcePath, type StructureLanguage } from './language';
export type {
  FigureElement,
  NoteElement,
  StructureDocument,
  StructureElement,
  StructureRelation,
  TypeElement,
} from './document';
export { figureName, figureOf, figureOfForm, FIGURES, PLAIN } from './figures/figures';
export {
  type AddedDeclaration,
  addFigure,
  addNote,
  addRelation,
  addType,
  allOf,
  anchorIds,
  attached,
  calledOf,
  changeNote,
  drawnAs,
  elementOf,
  type End,
  type Finding,
  findingsOf,
  LEAST,
  memberLines,
  missingSaid,
  MOST,
  moveElement,
  NOTE_COLORS,
  placeForNew,
  reconnect,
  relabel,
  relationOf,
  removeAll,
  resizeElement,
  showAs,
  sized,
  turn,
  typeSize,
  whyNotRelation,
} from './operations';
export { structureAgent } from './service/agent/agent';
export { structureChecks } from './checks';
export { structureSharing } from './collaborate';
export { structureItems } from './items';
export { needsIds, STRUCTURE_LINES, structureDocOf, structureOfLine, structureSharedOf } from './figures/objects';
export { structureReads } from './reads';
