/* What other tools may use of the Node.js library, on either side: a package.json read with where each part is written
   and changed as npm changes it, the tests a TypeScript or JavaScript file holds for the test runner of Node.js, what a
   build by tsc and a run of tests said, and the calls that install, build, test, run and stop with Node.js (whose
   service side reaches the computer through ide-io alone), and the functions of the agent that change a package.json. */
export * from './package-json';
export * from './tests-source';
export * from './results';
export * from './calls';
export * from './following';
export * from './debugs';
export { NodeInspector, chatterOf, fileUrlOf, pathOfUrl, valueOf } from './inspector';
export { packageFunctions, packageMeta, packageSaid, changed } from './agent';
export { nodeOf } from './settings';
