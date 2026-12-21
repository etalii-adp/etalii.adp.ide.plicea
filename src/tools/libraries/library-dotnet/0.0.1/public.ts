/* What other tools may use of the .NET library, on either side: a solution file (.slnx) and a project file (.csproj)
   read with where each part is written and changed by splices, the xUnit tests a C# file holds, what a build and a run
   of tests said, and the calls that build, test, run and stop with the dotnet CLI (whose service side reaches the
   computer through ide-io alone). */
export * from './slnx';
export * from './csproj';
export * from './tests-source';
export * from './results';
export * from './calls';
export { withAttribute, withoutAttribute, withText, withoutElement, withChild } from './edit';
export * from './debug-calls';
export * from './dap';
