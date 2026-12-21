/* What Problems shows of NVG 2.0.2 is what a standard XSD validator says (etalii.adp spec 117, SC-001, T027): for each
   file of fixtures/conformance, ten valid and fourteen broken, the findings of the schema are those xmllint gave for
   the same file and the same schemas, recorded in xmllint.json, each at the same line and in the same words. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { checkXml } from '../../../../libraries/library-xsd/0.0.1/public';
import { VERSIONS } from '../format/versions';
import { present } from '../../../../../core/platform/present';

const FOLDER = 'src/tools/adp-users/data-gis-nvg/0.0.1/tests/fixtures/conformance/';
const recorded = JSON.parse(readFileSync(`${FOLDER}xmllint.json`, 'utf8')) as {
  findings: Record<string, Array<[number, string]>>;
};
const files = readdirSync(FOLDER)
  .filter(name => name.endsWith('.nvg'))
  .map(name => name.slice(0, -'.nvg'.length))
  .sort();

test('there are at least 20 files, each with what xmllint found in it', () => {
  assert.ok(files.length >= 20, `${files.length} files`);
  assert.deepEqual(Object.keys(recorded.findings).sort(), files);
  assert.ok(
    files.filter(name => present(recorded.findings[name], 'recorded.findings[name]').length).length >= 10,
    'broken files',
  );
});

for (const name of files) {
  test(`${name}: the findings and their lines are xmllint's`, async () => {
    const found = await checkXml(
      readFileSync(`${FOLDER}${name}.nvg`, 'utf8'),
      present(VERSIONS[0], 'VERSIONS[0]').schemas,
    );
    assert.deepEqual(
      found.map(one => [one.line, one.message]),
      recorded.findings[name],
    );
  });
}
