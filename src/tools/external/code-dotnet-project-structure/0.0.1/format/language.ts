/* C# as the library of the project structures knows a language: what its source declares and where it is read. */
import type { StructureLanguage } from '../../../../libraries/library-project-structure/0.0.1/public';
import { joinedTypes, typesInSource } from './source';

export const language: StructureLanguage = {
  kind: 'code-dotnet-project-structure',
  fileKind: 'adp/code-dotnet-project-structure@0.0.1',
  name: 'C#',
  project: 'a .NET project',
  sections: [{ title: 'C# types', forms: ['class', 'record', 'struct', 'interface', 'enum', 'delegate'] }],
  files: { kinds: ['source-csharp'], endings: ['.cs'], made: /(^|\/)(bin|obj)\//i },
  typesIn: typesInSource,
  joined: joinedTypes,
  around: { called: 'Namespace', none: 'Global' },
  basesOf: () => 'Derives from',
  agent: {
    name: 'net_project_structure',
    shows: 'the C# types',
    example: {
      type: 'ILossModel',
      full: 'Atlas.Grid.Losses.ILossModel',
      file: 'Losses/ILossModel.cs',
      other: 'Feeder',
      otherFile: 'Feeder.cs',
    },
  },
};
