/* The schema files of NVG 2.0.2 (etalii.adp spec 117, FR-009, research R1): the .xsd files are those PROVENANCE.md
   records, byte for byte, and files.ts holds the same texts for the check of the service. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FILES } from '../format/schemas/2.0.2/files';

const FOLDER = 'src/tools/adp-users/data-gis-nvg/0.0.1/format/schemas/2.0.2/';

test('the schema files are those PROVENANCE.md records, and files.ts holds each as it is', () => {
  const recorded = Object.fromEntries(
    [...readFileSync(`${FOLDER}PROVENANCE.md`, 'utf8').matchAll(/^\| `([^`]+\.xsd)` \| `([0-9a-f]{64})` \|$/gm)].map(
      found => [found[1], found[2]],
    ),
  );
  const files = readdirSync(FOLDER)
    .filter(name => name.endsWith('.xsd'))
    .sort();
  assert.deepEqual(Object.keys(recorded).sort(), files);
  assert.deepEqual(Object.keys(FILES).sort(), files);
  for (const name of files) {
    const bytes = readFileSync(FOLDER + name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), recorded[name], name);
    assert.equal(FILES[name], bytes.toString('utf8'), name);
  }
});
