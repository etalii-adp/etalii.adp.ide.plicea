/* What the service finds wrong in NVG (etalii.adp spec 117, FR-010, FR-011, FR-014, FR-024, contracts/findings.md):
   nothing in a valid file; a finding of the schema as an error at its line; where the text stops being well-formed; a
   root that is not NVG's; a version no schema is held of; and a symbol that is not drawn as a warning at its element. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checks as checked } from '../service/checks/checks';
import { present } from '../../../../../core/platform/present';

/* the fixtures' symbols are APP-6D, so the documents checked here say that is their symbol set, as their entry would */
const checks: typeof checked = file => checked({ ...file, keys: { symbolSet: 'app6d', ...file.keys } });

const SMALL = readFileSync('src/tools/adp-users/data-gis-nvg/0.0.1/tests/fixtures/small.nvg', 'utf8');

test('a valid file has nothing wrong', async () => {
  assert.deepEqual(await checks({ text: SMALL }), []);
});

test('what the schema of NVG 2.0.2 refuses is an error at its line', async () => {
  const found = await checks({ text: SMALL.replace('x="5.12"', 'x="east"') });
  assert.equal(found.length, 1);
  assert.equal(present(found[0], 'found[0]').severity, 'error');
  assert.equal(present(found[0], 'found[0]').line, 4);
  assert.match(present(found[0], 'found[0]').message, /LongitudeType/);
  const missing = await checks({ text: SMALL.replace(' uri="urn:line:1"', '') });
  assert.deepEqual(
    missing.map(one => [one.severity, one.line]),
    [['error', 5]],
  );
});

test('a text that is not well-formed is one error where it breaks', async () => {
  const found = await checks({ text: SMALL.replace('<polyline', '<polyline <') });
  assert.equal(found.length, 1);
  assert.equal(present(found[0], 'found[0]').severity, 'error');
  assert.equal(present(found[0], 'found[0]').line, 5);
  assert.ok(present(found[0], 'found[0]').column);
  assert.match(present(found[0], 'found[0]').message, /not well-formed/);
});

test('a root that is not NVG, and a version no schema is held of, say so at the root', async () => {
  const foreign = await checks({ text: SMALL.replace('xmlns="https://tide.act.nato.int/schemas/2012/10/nvg"', '') });
  assert.deepEqual(
    foreign.map(one => [one.severity, one.line]),
    [['error', 3]],
  );
  const older = await checks({ text: SMALL.replace('version="2.0.2"', 'version="1.5.0"') });
  assert.equal(present(older[0], 'older[0]').severity, 'warning');
  assert.equal(present(older[0], 'older[0]').line, 3);
  assert.match(present(older[0], 'older[0]').message, /NVG 1\.5\.0/);
});

test('a symbol that is not drawn is a warning at its element', async () => {
  const found = await checked({
    text: SMALL.replace('symbol="app6d:', 'symbol="app6b:'),
    keys: { symbolSet: 'app6b' },
  });
  assert.deepEqual(
    found.map(one => [one.severity, one.line, one.column]),
    [['warning', 4, 3]],
  );
});

test('the version the entry reads a file as is the one it is checked against, and a version the file says that differs is a warning at the root (FR-017, FR-019)', async () => {
  assert.deepEqual(await checks({ text: SMALL, keys: { nvg: '2.0.2' } }), []);
  const other = await checks({ text: SMALL.replace('version="2.0.2"', 'version="2.0.0"'), keys: { nvg: '2.0.2' } });
  assert.equal(present(other[0], 'other[0]').severity, 'warning');
  assert.equal(present(other[0], 'other[0]').line, 3);
  assert.match(present(other[0], 'other[0]').message, /NVG 2\.0\.0, and its entry reads it as NVG 2\.0\.2/);
  assert.match(present(other[0], 'other[0]').message, /Set the file's version/);
});

test("the tool's NVG version setting is the version a file is checked against where its entry says none, and its entry overrides it", async () => {
  const older = SMALL.replace('version="2.0.2"', 'version="2.0.0"');
  assert.deepEqual(await checks({ text: SMALL, settings: { version: '2.0.2' } }), []);
  const set = await checks({ text: older, settings: { version: '2.0.2' } });
  assert.equal(present(set[0], 'set[0]').severity, 'warning');
  assert.match(present(set[0], 'set[0]').message, /NVG 2\.0\.0, and the NVG version of the settings is 2\.0\.2/);
  assert.match(present(set[0], 'set[0]').message, /or the NVG version in Settings > Tools/);
  /* the entry overrides the setting, and says so */
  const entry = await checks({ text: older, keys: { nvg: '2.0.2' }, settings: { version: '2.0.2' } });
  assert.match(present(entry[0], 'entry[0]').message, /its entry reads it as NVG 2\.0\.2/);
  /* a setting no schema is held of is as none */
  const none = await checks({ text: older, settings: { version: '9.9' } });
  assert.match(present(none[0], 'none[0]').message, /holds the schema of 2\.0\.2 only/);
});

test('a symbol of the other symbol set than the document’s is a warning at its element', async () => {
  const found = await checked({ text: SMALL });
  assert.deepEqual(
    found.map(one => [one.severity, one.line, one.column]),
    [['warning', 4, 3]],
  );
  assert.match(present(found[0], 'found[0]').message, /is APP-6D, and the symbol set of this document is APP-6B/);
  assert.deepEqual(await checked({ text: SMALL, settings: { symbolSet: 'app6d' } }), []);
  assert.equal(
    (await checked({ text: SMALL, keys: { symbolSet: 'app6b' }, settings: { symbolSet: 'app6d' } })).length,
    1,
  );
});
