/* Rust as the library of the project structures knows a language: what its source declares and where it is read. The
   code of a crate is as much modules and functions as types, so the Toolbox lists those as well. */
import type { StructureLanguage } from '../../../../libraries/library-project-structure/0.0.1/public';
import { typesInSource } from './source';

export const language: StructureLanguage = {
  kind: 'code-rust-project-structure',
  fileKind: 'adp/code-rust-project-structure@0.0.1',
  name: 'Rust',
  project: 'a Rust project',
  sections: [
    { title: 'Rust types', forms: ['struct', 'enum', 'trait', 'type', 'union'] },
    { title: 'Modules and functions', forms: ['module', 'function'] },
  ],
  files: { kinds: ['source-rust'], endings: ['.rs'], made: /(^|\/)target\//i },
  typesIn: typesInSource,
  around: { called: 'Module', none: 'That of its file' },
  basesOf: form =>
    form === 'module' ? 'Takes from' : form === 'trait' ? 'Asks for' : form === 'type' ? 'Stands for' : 'Implements',
  agent: {
    name: 'rust_project_structure',
    shows: 'the structs, enums, traits, types, public functions and modules (files, called ./ and their name)',
    example: {
      type: 'Tariff',
      full: 'Tariff',
      file: 'src/tariffs/tariff.rs',
      other: './lib',
      otherFile: 'src/lib.rs',
    },
  },
};
