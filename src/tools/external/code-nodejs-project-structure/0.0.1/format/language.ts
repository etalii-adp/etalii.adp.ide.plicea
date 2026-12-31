/* TypeScript, and JavaScript with it, as the library of the project structures knows a language: what its source
   declares and where it is read. The code of a Node.js project is as much modules and functions as types, so the Toolbox
   lists those as well. */
import type { StructureLanguage } from '../../../../libraries/library-project-structure/0.0.1/public';
import { typesInSource } from './source';

export const language: StructureLanguage = {
  kind: 'code-nodejs-project-structure',
  fileKind: 'adp/code-nodejs-project-structure@0.0.1',
  name: 'TypeScript',
  project: 'a Node.js project',
  sections: [
    { title: 'TypeScript types', forms: ['class', 'interface', 'type', 'enum'] },
    { title: 'Modules and functions', forms: ['module', 'function'] },
  ],
  files: {
    kinds: ['source-typescript'],
    endings: ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'],
    /* what is installed, what a build and a run of the tests make, and what only describes a package without types */
    made: /(^|\/)(node_modules|dist|build|out|coverage|\.next|\.nuxt|\.turbo)\/|(?:\.d\.[cm]?ts$)/i,
  },
  typesIn: typesInSource,
  around: { called: 'Namespace', none: 'None' },
  basesOf: form => (form === 'module' ? 'Takes from' : form === 'type' ? 'Made of' : 'Extends'),
  agent: {
    name: 'nodejs_project_structure',
    shows: 'the classes, interfaces, types, enums, exported functions and modules (files, called ./ and their name)',
    example: {
      type: 'OutageStore',
      full: 'OutageStore',
      file: 'src/outages/store.ts',
      other: './server',
      otherFile: 'src/server.ts',
    },
  },
};
