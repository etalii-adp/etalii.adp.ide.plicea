/* What other tools may use of the Python library, on either side: a pyproject.toml read with where each part is written
   and changed as uv and a person change it, the programs of a project and the tests a Python file holds, what compiling
   and a run of tests said, the calls that install, compile, test, run, debug and stop with Python (whose service side
   reaches the computer through ide-io alone), Python as the settings say it, and the functions of the agent that change a pyproject.toml. */
export * from './requirement';
export * from './pyproject';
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
