/* What other tools may use of the Python library, on either side: a pyproject.toml read with where each part is written
   and changed as uv and a person change it, the programs of a project and the tests a Python file holds, what compiling
   and a run of tests said, the calls that install, compile, test, run, debug and stop with Python (whose service side
   reaches the computer through ide-io alone), Python as the settings say it, and the functions of the agent that change a pyproject.toml. */
export { areVersions, isPythonName, readRequirement, type Requirement, requirementText, sameName } from './requirement';
export {
  type PyprojectBox,
  type PyprojectFinding,
  FIELDS,
  type PythonField,
  type PythonFields,
  type PythonUse,
  SOURCES,
  type PythonSource,
  type PythonDependency,
  type PythonScript,
} from './pyproject/python-fields';
export { type PythonMember, type PythonWorkspace, type Pyproject, calledBy, useSaid, useOf } from './pyproject/reading';
export {
  readPyproject,
  projectPathOf,
  projectNameOf,
  isGlob,
  memberTakes,
  workspaceHolds,
  setField,
  addMember,
  removeMember,
  type DependencyChange,
  setDependency,
  removeDependency,
  moveDependency,
  setScript,
  removeScript,
} from './pyproject';
export { launchOfProgram, programsOf, type PythonProgram, wordsOfProgram } from './targets';
export { isTestFile, type SourceTest, testsInSource } from './tests-source';
export {
  type CodeDiagnostic,
  fullNameOf,
  type Outcome,
  partsOfName,
  resultsOf,
  runOf,
  testOfCase,
  type TestResult,
  type TestRun,
  toldIn,
  type ToldTests,
  typeErrorsIn,
} from './results';
export { pythonCalls } from './service/calls/calls';
export { programOutput } from './service/calls/python';
export {
  type Built,
  type Discovered,
  EXITED,
  type FoundTest,
  type RunExited,
  type StartedRun,
  type Tested,
  type TestProject,
} from './service/calls/results';
export { PYTHON_DEBUGS } from './debugging/debugs';
export { settledFor } from './settings';
export { NO_PYTHON } from './environment';
export type { GivenProgram } from './programs';
export {
  changed,
  dependencyFunctions,
  fieldFunction,
  problemsSaid,
  projectMeta,
  projectSaid,
  scriptFunctions,
  sourceSaid,
  workspaceSaid,
} from './service/agent/agent';
