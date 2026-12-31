/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient). It is a tool a person
   adds to a folder, a .NET solution, a .NET project or a C# file (Add Tool in its context menu, kept in the .adp under
   tools), and only there it adds Dependencies to the ways the item shows in. */
import type { AddedWay, ToolClient } from '../../../../../core/client/contract/statement';
import { kind as area } from '../../../../adp-users/structure-area/0.0.1/public';
import { kind as group } from '../../../../adp-users/structure-group/0.0.1/public';
import { kind as file } from '../../../../adp-users/source-csharp/0.0.1/public';
import { kind as project } from '../../../code-dotnet-project/0.0.1/public';
import { kind as solution } from '../../../code-dotnet-solution/0.0.1/public';
import { view } from './view';

const KINDS = [solution.name, project.name, group.name, area.name, file.name] as const;

export const tool = {
  adds: KINDS.map((kind): AddedWay => ({ kind, way: 'dependencies', view, added: '.NET C# dependencies' })),
} satisfies ToolClient;
