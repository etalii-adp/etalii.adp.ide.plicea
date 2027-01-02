/* What the tests in a tool's folder (src/tools/<set>/<tool>/tests/) may use of the shared tests' helpers (etalii.adp
   spec 110, FR-030): a folder on disk and its git, a project the program opens on it, the program and a page of it,
   the example's server, the wires of a collaboration in memory, and a clone of etalii.adp beside this one. A tool's
   test imports these from here and nothing of test/unit/, so that the shared tests can change without a tool's. */
export { adp, cloneOfExample, cloneOfExamples, commit, EXAMPLES, moments, tempFolder, write } from '../unit/on-disk';
export { onProject, until } from '../unit/on-project';
export { CODE, page, PASSWORD, program, SILENT } from '../unit/program';
export { documentsOf, exampleProject, exampleServer, opened, refused, soon } from '../unit/support';
export { Room, settle, type MemoryWire } from '../unit/collaborate-wires';
export { guestServer } from '../unit/example-server';
export { fromEtaliiAdp } from '../unit/etalii-adp';
export {
  AI_ACT,
  AI_WAVE,
  BUSY,
  LOOK_AGAIN,
  REPAIR_CAFE,
  NOT_THE_PHONE,
  WHERE_WAS_IT,
  FOUR_YEARS,
  WHO_LIGHTS,
  PARTNER,
  BEST_YEAR,
  LAUGH,
  ONE_BOX,
  WALLS,
  WHY_LATE,
  NEW_YEAR,
  STILL_CODE,
  STILL_MEAT,
  WHO_IS_MIA,
  I_EARNED_THIS_FACE,
  everyPart,
  examples,
  FIELD_SERVICE,
  FUTURE_GENERATIONS,
  LITTER,
  KNOWLEDGE,
  ONE_OCEAN,
  OPENS,
  read,
  RED_CURTAIN,
  SHARED_WHEELS,
  EVERYONE_IS_RIGHT,
  ONE_SUBSTATION,
  ONE_WALL,
  typeOf,
} from './examples';
export { fresh, page as storesPage, until as storesUntil, type Server } from './stores';
export { named } from '../unit/support';
export { Held, opened as realOpened, until as realUntil } from './real-files';
