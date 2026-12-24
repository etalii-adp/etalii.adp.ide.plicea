/* What Rust is to the diagram of the dependencies: its words. */
import type { DependenciesLanguage } from '../../../../libraries/library-dependencies/0.0.1/public';

export const language: DependenciesLanguage = {
  id: 'rust',
  name: 'Rust',
  tool: 'adp/code-rust-dependencies',
  lives: { singleton: 'Singleton', scoped: 'Scoped', transient: 'Transient', unknown: 'Unknown' },
  means: {
    singleton: 'One for the whole program',
    scoped: 'One for each request',
    transient: 'A new one each time',
    unknown: 'The code does not say it',
  },
  service: { one: 'Trait', many: 'Traits', letter: 'T' },
  type: { one: 'Struct', many: 'Structs' },
  ways: { constructor: 'Parameter of its new', property: 'Property', field: 'Field' },
  needs: 'the files of a computer',
};
