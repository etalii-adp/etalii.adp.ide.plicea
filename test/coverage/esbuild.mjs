/* esbuild while the coverage of the tests is measured (hooks.mjs): what it bundles is not made smaller, so that what
   ran is told apart line by line, and has the map to its sources in a file beside it. */
import * as esbuild from 'esbuild';
import { basename, dirname } from 'node:path';
import { packageAddress } from './measured.mjs';

export * from 'esbuild';

/* The program runs the service side of a tool's package as the body of a function (src/service/adp-workspace.ts), which
   has no address to be found by, so the package says one itself. */
const SERVICE_SIDE = /^(service|serve)\.js$/;
const addressed = options => {
  if (!options.outfile || !SERVICE_SIDE.test(basename(options.outfile))) {
    return {};
  }
  const address = packageAddress(basename(dirname(options.outfile)), basename(options.outfile));
  return { banner: { ...options.banner, js: `${options.banner?.js ?? ''}\n//# sourceURL=${address}` } };
};
export const build = options =>
  esbuild.build(
    options.bundle && options.write !== false
      ? { ...options, ...addressed(options), minify: false, sourcemap: 'external' }
      : options,
  );
export default { ...esbuild.default, build };
