/* What a process of Node does differently while the coverage of the tests is measured (test/coverage/run.mjs): loaded
   with --import into every script a test starts, so that no test and no build says anything of coverage itself.

   - What asks for esbuild or playwright gets it by way of esbuild.mjs and browser.mjs beside this file: what is
     bundled comes with a map to its sources, and every page of a browser is measured.
   - The program ends as a script does when a test stops it, since Node writes what ran only when a process ends by
     itself. On Windows a process that is stopped hears nothing of it, so there the program is measured in its pages
     alone. */
import { registerHooks } from 'node:module';
import { basename } from 'node:path';

const instead = {
  esbuild: new URL('esbuild.mjs', import.meta.url).href,
  playwright: new URL('browser.mjs', import.meta.url).href,
};
registerHooks({
  resolve(specifier, context, next) {
    const url = instead[specifier];
    return url && context.parentURL !== url ? { url, shortCircuit: true } : next(specifier, context);
  },
});

if (basename(process.argv[1] ?? '') === 'adp-workspace.mjs') {
  process.once('SIGTERM', () => process.exit(0));
}
