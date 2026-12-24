/* What TypeScript is to the diagram of the dependencies: its words. */
import type { DependenciesLanguage } from '../../../../libraries/library-dependencies/0.0.1/public';

export const language: DependenciesLanguage = {
  id: 'typescript',
  name: 'TypeScript',
  tool: 'adp/code-nodejs-dependencies',
  lives: { singleton: 'Singleton', scoped: 'Scoped', transient: 'Transient', unknown: 'Unknown' },
  means: {
    singleton: 'One for the whole program',
    scoped: 'One for each request, or each child container',
    transient: 'A new one each time',
    unknown: 'The code does not say it',
  },
  service: { one: 'Interface', many: 'Interfaces', letter: 'I' },
  type: { one: 'Class', many: 'Classes' },
  ways: { constructor: 'Constructor parameter', property: 'Property', field: 'Field' },
  needs: 'the files of a computer',
};
