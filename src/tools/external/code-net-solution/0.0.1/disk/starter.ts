/* What a new .NET solution starts with: a solution file with its solution folder for the source, as Visual Studio and
   `dotnet new sln --format slnx` start one, to which the designer adds the projects of the hierarchy; where the agent
   adds one, the same file without the folder. */
/* a solution file with the solution folders named, as /src/, as `dotnet new sln --format slnx` writes one */
const newSolutionFile = (folders: readonly string[] = []): string =>
  ['<Solution>', ...folders.map(name => `  <Folder Name="${name}" />`), '</Solution>', ''].join('\n');

export const newExampleFile = (): string => newSolutionFile(['/src/']);
export const newEmptyFile = (): string => newSolutionFile();
