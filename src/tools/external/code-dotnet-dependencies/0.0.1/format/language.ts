/* What C# is to the diagram of the dependencies: its words. */
import type { DependenciesLanguage } from '../../../../libraries/library-dependencies/0.0.1/public';

export const language: DependenciesLanguage = {
  id: 'csharp',
  name: 'C#',
  tool: 'adp/code-dotnet-dependencies',
  lives: { singleton: 'Singleton', scoped: 'Scoped', transient: 'Transient', unknown: 'Unknown' },
  means: {
    singleton: 'One for the whole program',
    scoped: 'One for each scope, as a web request',
    transient: 'A new one each time',
    unknown: 'The code does not say it',
  },
  service: { one: 'Interface', many: 'Interfaces', letter: 'I' },
  type: { one: 'Class', many: 'Classes' },
  ways: { constructor: 'Constructor parameter', property: 'Property', field: 'Field' },
  needs: 'the .NET SDK',
};
