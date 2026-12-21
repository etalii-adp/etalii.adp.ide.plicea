/* Makes the reference engravings (etalii.adp spec 120, FR-040, contracts/engraving.md): runs LilyPond 2.26.0 with
   dump.ly on every example score and every construct score, and writes what it placed where to
   tests/reference/json/<name>.json, which is committed. The examples were written for older versions of LilyPond, so
   each is engraved from a copy brought up to 2.26 by LilyPond's own convert-ly, which changes how a file is written and
   not its music; the files of the examples themselves stay as published. With --check it writes nothing and fails where what LilyPond
   makes now differs from what is committed. LilyPond is the one $LILYPOND names, else `lilypond` on the path; the CI job
   music-reference installs 2.26.0 from its release on gitlab.com.
   node src/tools/external/arts-music-engraving/0.0.1/tests/reference/make.mjs [--check] */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../../..');
const LILYPOND = process.env.LILYPOND || 'lilypond';
const VERSION = '2.26.0';
const CONVERT = join(dirname(LILYPOND), 'convert-ly');

/* a copy of the folder of a score, every file of LilyPond in it converted to 2.26; a file without a \version of its own
   is taken to be of the version the files of its folder name */
function converted(folder, into) {
  cpSync(folder, into, { recursive: true });
  const files = readdirSync(into, { recursive: true, encoding: 'utf8' }).filter(path => /\.i?ly$/.test(path));
  const versions = files.flatMap(path =>
    [...readFileSync(join(into, path), 'utf8').matchAll(/\\version\s+"([\d.]+)"/g)].map(m => m[1]),
  );
  const most = versions.sort((a, b) => versions.filter(v => v === b).length - versions.filter(v => v === a).length)[0];
  /* a picture a score's cover shows and the published folder left out with the build files: an empty one in its place */
  for (const path of files) {
    for (const [, picture] of readFileSync(join(into, path), 'utf8').matchAll(/"([^"]+\.eps)"/g)) {
      if (!existsSync(join(into, picture)) && !existsSync(join(into, dirname(path), picture))) {
        mkdirSync(dirname(join(into, picture)), { recursive: true });
        writeFileSync(join(into, picture), '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 1 1\n');
      }
    }
  }
  for (const path of files) {
    const own = /\\version\s+"/.test(readFileSync(join(into, path), 'utf8'));
    execFileSync(CONVERT, ['-e', ...(own || !most ? [] : ['-f', most]), path], { cwd: into, stdio: 'ignore' });
  }
}

/* the scores that are engraved: each example's score and every construct score, by a name of its own */
export const SCORES = {
  'beethoven-op13-1': 'examples/atlas-platform/arts/beethoven-op13-1/pathetique-1.ly',
  'haydn-op76-1': 'examples/atlas-platform/arts/haydn-op76-1/1/score.ly',
  'mozart-kv525': 'examples/atlas-platform/arts/mozart-kv525/MozartWA-KV525.ly',
  'schubert-d911': 'examples/atlas-platform/arts/schubert-d911/einsamkeit.ly',
  'mozart-kv488': 'examples/orchestral-scores/scores/mozart-kv488/Mozart-KV488.ly',
  'mendelssohn-op42': 'examples/orchestral-scores/scores/mendelssohn-op42/score.ly',
  ...Object.fromEntries(
    ['a-part', 'clefs-keys-times', 'grand-staff', 'marks', 'repeats', 'ten-instruments', 'verses'].map(name => [
      `construct-${name}`,
      relative(root, join(here, '..', 'constructs', `${name}.ly`)),
    ]),
  ),
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const version = execFileSync(LILYPOND, ['--version'], { encoding: 'utf8' });
  if (!version.includes(`LilyPond ${VERSION}`)) {
    throw new Error(`LilyPond ${VERSION} is needed, not ${version.split('\n')[0]}`);
  }
  const into = join(here, 'json');
  mkdirSync(into, { recursive: true });
  const scratch = mkdtempSync(join(tmpdir(), 'music-reference-'));
  const differ = [];
  try {
    for (const [name, path] of Object.entries(SCORES)) {
      const out = join(scratch, `${name}.json`);
      const started = Date.now();
      const copy = join(scratch, `${name}-files`);
      /* the whole folder of the example, as a score may include a file a level up */
      const group = path
        .split('/')
        .slice(0, path.startsWith('examples/') ? 4 : -1)
        .join('/');
      converted(join(root, group), copy);
      const file = join(copy, relative(group, path));
      execFileSync(
        LILYPOND,
        [
          '-dinclude-settings=' + join(here, 'dump.ly'),
          '-dno-point-and-click',
          '-o',
          join(dirname(file), `${name}-engraved`),
          file,
        ],
        {
          cwd: dirname(file),
          env: { ...process.env, DUMP_OUT: out },
          stdio: ['ignore', 'ignore', 'pipe'],
        },
      );
      /* a file of several books, as Mozart's with its cover, is dumped a book to a file */
      const books = [];
      for (let book = 1; existsSync(book === 1 ? out : `${out}.${book}`); book++) {
        books.push(JSON.parse(readFileSync(book === 1 ? out : `${out}.${book}`, 'utf8')));
      }
      const made =
        JSON.stringify({ file: path, lilypond: VERSION, books: books.map(({ lilypond, ...book }) => book) })
          .replace(/},\{"kind"/g, '},\n{"kind"')
          .replace(/,\{"book"/g, ',\n{"book"') + '\n';
      const kept = join(into, `${name}.json`);
      if (check) {
        if (!existsSync(kept) || readFileSync(kept, 'utf8') !== made) {
          differ.push(name);
        }
      } else {
        writeFileSync(kept, made);
      }
      console.log(`${name}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  if (differ.length) {
    console.error(
      `LilyPond ${VERSION} now engraves these differently from what is committed: ${differ.join(', ')}. Run make.mjs and commit the JSON.`,
    );
    process.exit(1);
  }
}
