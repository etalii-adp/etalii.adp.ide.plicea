/* What Python is to the diagram of the dependencies: its words. */
import type { DependenciesLanguage } from '../../../../libraries/library-dependencies/0.0.1/public';

export const language: DependenciesLanguage = {
  id: 'python',
  name: 'Python',
  tool: 'adp/code-python-dependencies',
  lives: { singleton: 'Singleton', scoped: 'Scoped', transient: 'Transient', unknown: 'Unknown' },
  means: {
    singleton: 'One for the whole program',
    scoped: 'One for each request, or each context',
    transient: 'A new one each time',
    unknown: 'The code does not say it',
  },
  service: { one: 'Protocol', many: 'Protocols', letter: 'P' },
  type: { one: 'Class', many: 'Classes' },
  ways: { constructor: 'Constructor parameter', property: 'Property', field: 'Attribute' },
  needs: 'Python',
};
