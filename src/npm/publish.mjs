/* Publishes the three packages pack.mjs wrote to out/npm/ on npm, the desktop package before @etalii/plicea, which
   depends on it. The Release workflow runs it for a tag vX.Y.Z, with npm's trusted publishing: npm trusts the
   workflow release.yml of this repository by its OIDC token, so no token is kept anywhere, and every version carries
   its provenance.

   A release goes under the dist-tag latest and a preview (a version with a suffix, as 0.1.3-preview.11) under next,
   so that npx @etalii/plicea starts the last release and npx @etalii/plicea@next the last preview. While a package has
   no release under latest yet, only the placeholder its first publication by hand left there (0.0.0-...), a preview
   goes under latest instead, so that npx @etalii/plicea starts it. A version that is already published is left as it
   is, so that a release can be run again.

   node src/npm/publish.mjs <version> [--dry-run] */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProgram } from '../../scripts/programs.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const version = process.argv[2];
const dryRun = process.argv.includes('--dry-run');
if (!version || version.startsWith('-')) {
  console.error('Usage: node src/npm/publish.mjs <version> [--dry-run]');
  process.exit(2);
}
const preview = version.includes('-');
/* in the order they are published: @etalii/plicea needs the desktop package of its version */
const names = ['@etalii/adp-plicea-service', '@etalii/adp-plicea-desktop', '@etalii/plicea'];

const npm = (args, options = {}) => runProgram('npm', args, { encoding: 'utf8', ...options });

/* what the registry knows of a package: undefined where it does not know it, or not that */
const view = (spec, field) => {
  const asked = npm(['view', spec, field, '--json']);
  if (asked.status !== 0 || !asked.stdout.trim()) {
    return undefined;
  }
  return JSON.parse(asked.stdout);
};

for (const name of names) {
  const file = join(root, 'out', 'npm', `${name.slice(1).replace('/', '-')}-${version}.tgz`);
  if (!existsSync(file)) {
    console.error(`${file} is missing: run node src/npm/pack.mjs ${version} first.`);
    process.exit(1);
  }
  if (!dryRun && view(`${name}@${version}`, 'version')) {
    console.log(`${name}@${version} is published already.`);
    continue;
  }
  const latest = view(name, 'dist-tags.latest');
  const tag = !preview || latest === undefined || String(latest).startsWith('0.0.0') ? 'latest' : 'next';
  const args = ['publish', file, '--access', 'public', '--tag', tag];
  if (dryRun) {
    args.push('--dry-run');
  }
  /* provenance comes with trusted publishing; it is asked for where the workflow can give it */
  else if (process.env.GITHUB_ACTIONS) {
    args.push('--provenance');
  }
  console.log(`npm ${args.join(' ')}`);
  const published = npm(args, { stdio: 'inherit' });
  if (published.status !== 0) {
    if (published.error) {
      console.error(published.error.message);
    }
    process.exit(published.status ?? 1);
  }
}
