/* Fetches LilyPond 2.26.0's own regression inputs (input/regression of its source at the tag v2.26.0) into
   tests/reference/regression/, which git leaves out: they are GPL, so they are read by the tests and never kept here
   (etalii.adp spec 120, research R6). node src/tools/external/arts-music-engraving/0.0.1/tests/reference/fetch-regression.mjs */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAG = 'v2.26.0';
const URL = `https://gitlab.com/lilypond/lilypond/-/archive/${TAG}/lilypond-${TAG}.tar.gz?path=input/regression`;
const into = join(dirname(fileURLToPath(import.meta.url)), 'regression');

/* with curl, which GitLab answers where it refuses Node's own fetch */
const archive = join(into, '..', 'regression.tar.gz');
execFileSync('curl', ['-fsSL', URL, '-o', archive], { stdio: 'inherit' });
rmSync(into, { recursive: true, force: true });
mkdirSync(into, { recursive: true });
execFileSync('tar', ['-xzf', archive, '-C', into, '--strip-components=1']);
rmSync(archive);
console.log(`LilyPond ${TAG}'s regression inputs are in ${into}`);
