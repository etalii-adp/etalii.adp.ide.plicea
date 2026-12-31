/* What other tools may use of the Node.js library, on either side: a package.json read with where each part is written
   and changed as npm changes it, the tests a TypeScript or JavaScript file holds for the test runner of Node.js, what a
   build by tsc and a run of tests said, and the calls that install, build, test, run and stop with Node.js (whose
   service side reaches the computer through ide-io alone), and the functions of the agent that change a package.json. */
export type {
  PackageBox,
  PackageFinding,
  PackageScript,
  PackageDependency,
  PackageWorkspace,
  PackageJson,
} from './package-shapes';
export { readPackageJson, packageNameOf } from './read-package-json';
export {
  workspaceTakes,
  withPackage,
  FIELDS,
  type PackageField,
  setField,
  setScript,
  removeScript,
  setDependency,
  removeDependency,
  workspacePathOf,
  addWorkspace,
  removeWorkspace,
} from './package-json';
export { isTestFile, JOIN, namePatternOf, type SourceTest, testsInSource } from './tests-source';
export {
  type BuildDiagnostic,
  diagnosticsOf,
  type Outcome,
  resultsOfJunit,
  runOf,
  type TestResult,
  type TestRun,
} from './results';
export { nodeCalls, type NodeCallsOf, nodeLauncher } from './service/calls/calls';
export {
  type Built,
  type Discovered,
  EXITED,
  type FoundTest,
  type RunExited,
  type StartedRun,
  type Tested,
  type TestPackage,
} from './service/calls/results';
export {
  ENDED,
  followed,
  type Following,
  OUTPUTS,
  scriptOutput,
  STARTED,
  type WorkEnded,
  type WorkStarted,
} from './following';
export { NODE_DEBUGS } from './debugs';
export { NodeInspector } from './node-inspector';
export { chatterOf, fileUrlOf, pathOfUrl, valueOf } from './inspector';
export { packageFunctions, packageMeta, packageSaid, changed } from './service/agent/agent';
export { nodeOf } from './settings';
