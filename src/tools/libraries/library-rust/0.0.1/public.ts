/* What other tools may use of the Rust library, on either side: a Cargo.toml read with where each part is written and
   changed as cargo and a person change it, the targets of a crate and the tests a Rust file holds, what a build by cargo
   and a run of tests said, the calls that build, check, test, run and stop with cargo (whose service side reaches the
   computer through ide-io alone), and the functions of the agent that change a Cargo.toml. */
export * from './cargo-toml';
export * from './targets';
export * from './tests-source';
export { blanked } from './source-text';
export * from './results';
export * from './calls';
export {
  changed,
  crateSaid,
  dependencyFunctions,
  fieldFunction,
  packageMeta,
  problemsSaid,
  sourceSaid,
  workspaceMeta,
  workspaceSaid,
} from './agent';
