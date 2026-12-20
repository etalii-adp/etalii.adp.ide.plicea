/* What a new .NET project starts with: where a person adds one, a console application, as `dotnet new console`
   writes its project file, which shows what the designer is for; where the agent adds one, a class library, the
   structure of a project with nothing it starts, which the agent makes what it needs. */
import { newCsproj } from '../../../../libraries/library-dotnet/0.0.1/disk/public';

export const newExampleFile = (): string => newCsproj('console');
export const newEmptyFile = (): string => newCsproj('classlib');
