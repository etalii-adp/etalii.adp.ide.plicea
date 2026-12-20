/* What a new .NET solution starts with: a solution file with its solution folder for the source, as Visual Studio and
   `dotnet new sln --format slnx` start one, to which the designer adds the projects of the hierarchy; where the agent
   adds one, the same file without the folder. */
import { newSolutionFile } from '../../../../libraries/library-dotnet/0.0.1/disk/public';

export const newExampleFile = (): string => newSolutionFile(['/src/']);
export const newEmptyFile = (): string => newSolutionFile();
