/* What other tools may use of the Python library, on either side: a pyproject.toml read with where each part is written
   and changed as uv and a person change it, the programs of a project and the tests a Python file holds, what compiling
   and a run of tests said, the calls that install, compile, test, run, debug and stop with Python (whose service side
   reaches the computer through ide-io alone), Python as the settings say it, and the functions of the agent that change a pyproject.toml. */
export * from './requirement';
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
export * from './targets';
export * from './tests-source';
export * from './results';
export * from './calls';
export * from './debugs';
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
} from './agent';
