/* What other tools may use of the library of the dependencies, on either side: what a language says of itself, what its
   reader answers, the file of the diagram, and what the service statement of a tool is made of. */
export type {
  Analysis,
  AnyOf,
  bare,
  Chosen,
  Condition,
  Given,
  Life,
  LIVES,
  Note,
  NOTHING_READ,
  Registration,
  Root,
  Switch,
  Take,
  TypeRead,
  WayIn,
  WAYS_IN,
} from './analysis';
export type { DependenciesLanguage } from './language';
export { KEEPS, readDependencies, writeDependencies, analysisOf } from './kept';
export { cardsOf, composed, holds } from './composition';
export { examined, problemSaid } from './composition/examined';
export { analysisSaid } from './said';
export { dependenciesCalls, type SourceReader } from './service/calls/calls';
export { dependenciesChecks } from './checks';
export { analysisBy } from './choices';
export {
  codeOf,
  isPlain,
  objectsIn,
  uncapped,
  unread,
  type Handed,
  type Marked,
  type Place,
  type Registered,
  type Scope,
  type TypeAt,
  type Value,
} from './follow';
export { contained } from './follow/contained';
export type { Frameworks, Run, Words } from './follow/run';
export type {
  Arg,
  Arm,
  Expr,
  Field,
  Fn,
  Import,
  Module,
  Param,
  Part,
  ProgramSeen,
  Start,
  Step,
  TypeSaid,
  TypeSeen,
} from './program';
export { analysisOfItem, sourcesOf, type SourceFile, type Sources } from './sources';
export { withRecords } from './records';
