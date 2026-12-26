/* The scores of the examples, Atlas's Arts area and the Orchestral Scores (etalii.adp spec 120, FR-045 to FR-048, T050,
   T051): each is free to use as
   its own header says, CC0, public domain or CC BY, with the licence's text and where it comes from beside it, and the
   SHA-256 of every file as published; and each opens with no error, its included files read from beside it. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { checks } from '../service/checks/checks';
import { present } from '../../../../../core/platform/present';

const FOLDERS = ['examples/atlas-platform/arts', 'examples/orchestral-scores/scores'];
const FREE = /^(CC0-1\.0|Public Domain|Creative Commons Public Domain|CC BY( \d\.\d)?|CC-BY-\d\.\d)$/i;

const scores = FOLDERS.flatMap(folder =>
  readdirSync(folder)
    .filter(name => statSync(join(folder, name)).isDirectory())
    .map(name => join(folder, name)),
);
const ARTS = 'examples';
const filesIn = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map(name => join(folder, name))
    .filter(path => statSync(path).isFile());

test('every score of the examples is free to use, says so in its own header, and is as it was published', () => {
  assert.ok(scores.length >= 6, 'the six scores');
  for (const score of scores) {
    const folder = score;
    const music = filesIn(folder).filter(path => /\.i?ly$/.test(path));
    const licences = new Set(
      music.flatMap(path =>
        [...readFileSync(path, 'utf8').matchAll(/^\s*license\s*=\s*"([^"]*)"/gm)].map(m => present(m[1], 'm[1]')),
      ),
    );
    assert.ok(licences.size, `${score}: a header says its licence`);
    for (const licence of licences) {
      assert.match(licence, FREE, `${score}: ${licence} is free to use`);
    }
    /* a tagline that names a licence names the same one */
    for (const path of music) {
      const tagline = /tagline\s*=.*creativecommons\.org\/licenses\/(\w+)/.exec(readFileSync(path, 'utf8'));
      if (tagline) {
        assert.equal(tagline[1], 'publicdomain', `${relative(ARTS, path)}: its tagline agrees`);
      }
    }
    assert.ok(existsSync(join(folder, 'LICENSE')), `${score}: the licence's text`);
    assert.match(readFileSync(join(folder, 'LICENSE'), 'utf8'), /CC0 1\.0 Universal/);
    const provenance = readFileSync(join(folder, 'PROVENANCE.md'), 'utf8');
    for (const path of music) {
      const sum = createHash('sha256').update(readFileSync(path)).digest('hex');
      assert.ok(
        provenance.includes(`| \`${relative(folder, path).replaceAll('\\', '/')}\` | \`${sum}\` |`),
        `${relative(ARTS, path)}: as published`,
      );
    }
  }
});

test('every score of the examples opens with no error', async () => {
  for (const score of scores) {
    const adps = filesIn(score).filter(path => path.endsWith('.adp'));
    for (const adp of adps) {
      for (const [, file] of readFileSync(adp, 'utf8').matchAll(
        /file: ([^,]+), name: "[^"]*", kind: adp\/arts-music-engraving/g,
      )) {
        const path = join(dirname(adp), present(file, 'file'));
        const found = await checks({
          text: readFileSync(path, 'utf8'),
          beside: named => {
            const at = join(dirname(path), named);
            return Promise.resolve(existsSync(at) ? readFileSync(at, 'utf8') : undefined);
          },
        });
        const errors = found.filter(one => typeof one !== 'string' && one.severity === 'error');
        assert.deepEqual(errors, [], relative(ARTS, path));
      }
    }
  }
});
