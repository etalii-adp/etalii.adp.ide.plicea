/* What other tools may use of the .NET library, on either side: a solution file (.slnx) and a project file (.csproj)
   and the file of central package versions
   (Directory.Packages.props) read with where each part is written and changed by splices, the xUnit tests a C# file holds, what a build and a run
   of tests said, and the calls that build, test, run and stop with the dotnet CLI (whose service side reaches the
   computer through ide-io alone). */
export {
  type SlnxProject,
  type SlnxFolder,
  type SlnxFinding,
  type Slnx,
  DEFAULT_BUILD_TYPES,
  DEFAULT_PLATFORMS,
  buildTypesOf,
  platformsOf,
  slashed,
  projectNameOf,
  folderNameOf,
  folderLabelOf,
  readSlnx,
  SlnxRefused,
  projectOf,
  addProject,
  removeProject,
  moveProject,
  setProjectAttribute,
  addFolder,
} from './slnx';
export { removeFolder, renameFolder, setConfigurations, newSlnx } from './folders-and-configurations';
export {
  type MsProperty,
  type MsPackage,
  type MsProjectReference,
  type MsFinding,
  type MsProject,
  readCsproj,
  OUTPUT_TYPES,
  type BuildOutput,
  NULLABLE,
  propertyOf,
  outputTypeOf,
  isTestProject,
  usesXunit,
  isRunnable,
  frameworksOf,
} from './csproj';
export {
  CsprojRefused,
  setProperty,
  PACKAGE,
  VERSION,
  packageOf,
  addPackage,
  setPackageVersion,
  withoutPackageVersion,
  removePackage,
  addProjectReference,
  removeProjectReference,
} from './edit-csproj';
export {
  addCentralPackage,
  centralFindings,
  centralOf,
  type CentralPackage,
  PACKAGES_PROPS,
  type PackagesProps,
  PackagesPropsRefused,
  readPackagesProps,
  removeCentralPackage,
  setCentralVersion,
  setManaged,
  setPinned,
} from './packages-props';
export { type SourceTest, testsInSource } from './tests-source';
export { blanked } from './source-text';
export {
  type BuildDiagnostic,
  diagnosticsOf,
  type Outcome,
  resultsOfTrx,
  testNameOf,
  type TestResult,
  type TestRun,
} from './results';
export { dotnetCalls, partsBelow, restoreCall } from './service/calls/calls';
export { runOutput } from './service/calls/dotnet';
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
export { withAttribute, withoutAttribute, withText, withoutElement, withChild } from './edit';
export { type DebuggedOf, dotnetDebugCalls, netcoredbgLauncher } from './debug-calls';
/* the dotnet CLI and the build type as the settings of .NET say them, for a tool that runs it for a purpose of its own */
export { configurationOf, sdkOf, type Sdk } from './settings';
export { DEBUGGER_RELEASES, debuggerAsset, debuggerFound, debuggerVersion } from './debug-install';
