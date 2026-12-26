/* What other tools may use of the Rust library, on either side: a Cargo.toml read with where each part is written and
   changed as cargo and a person change it, the targets of a crate and the tests a Rust file holds, what a build by cargo
   and a run of tests said, the calls that build, check, test, run and stop with cargo (whose service side reaches the
   computer through ide-io alone), and the functions of the agent that change a Cargo.toml. */
export {
  type CargoBox,
  type CargoFinding,
  FIELDS,
  type CargoField,
  SHARED_FIELDS,
  EDITIONS,
  RESOLVERS,
  type CargoFields,
  USES,
  type CargoUse,
  type CargoDependency,
} from './cargo-fields';
export {
  type CargoFeature,
  type CargoDeclared,
  type CargoMember,
  type CargoWorkspace,
  type CargoPackage,
  type CargoToml,
  readCargoToml,
  cratePathOf,
} from './read-cargo-toml';
export {
  crateNameOf,
  isGlob,
  memberTakes,
  workspaceHolds,
  type CargoOwner,
  setField,
  inheritField,
  setResolver,
  addMember,
  removeMember,
  type CargoPlace,
  type DependencyChange,
  setDependency,
  moveDependency,
  removeDependency,
  setFeature,
  removeFeature,
} from './cargo-toml';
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
