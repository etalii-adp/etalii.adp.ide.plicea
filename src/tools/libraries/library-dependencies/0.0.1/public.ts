/* What other tools may use of the library of the dependencies, on either side: what a language says of itself, what its
   reader answers, the file of the diagram, and what the service statement of a tool is made of. */
export type * from './analysis';
export type { DependenciesLanguage } from './language';
export { KEEPS, readDependencies, writeDependencies, analysisOf } from './kept';
export { cardsOf, composed, examined, holds, problemSaid } from './composition';
export { analysisSaid } from './said';
export { dependenciesCalls, type SourceReader } from './calls';
export { dependenciesChecks } from './checks';
export { analysisBy } from './choices';
export {
  codeOf,
  contained,
  isPlain,
  objectsIn,
  uncapped,
  unread,
  type Frameworks,
  type Handed,
  type Marked,
  type Place,
  type Registered,
  type Run,
  type Scope,
  type TypeAt,
  type Value,
  type Words,
} from './follow';
export type * from './program';
export { analysisOfItem, sourcesOf, type SourceFile, type Sources } from './sources';
export { withRecords } from './records';
