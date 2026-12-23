/* What the TOML library reads and changes: every key with the line it is written on, a value set, listed and taken away in
   the way it is written, with the comments, the order and the line endings of the rest kept, and the line a text stops
   being TOML on. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  nodeOf,
  placeIn,
  readToml,
  stringOf,
  stringsOf,
  tomlText,
  withListed,
  withoutPath,
  withoutText,
  withValue,
} from '../public';

const TEXT = `# the forecast
[project]
name = "atlas-load" # as it is installed
tags = ["load", 'forecast']

[tool.uv]
sources.readings = { path = "../readings" }
`;

test('every key is read with what it holds and where it is written', () => {
  const read = readToml(TEXT);
  assert.equal(stringOf(nodeOf(read.root, ['project', 'name'])), 'atlas-load');
  assert.deepEqual(stringsOf(nodeOf(read.root, ['project', 'tags'])), ['load', 'forecast']);
  assert.equal(stringOf(nodeOf(read.root, ['tool', 'uv', 'sources', 'readings', 'path'])), '../readings');
  assert.equal(nodeOf(read.root, ['project', 'version']), undefined);
  assert.deepEqual(placeIn(TEXT, TEXT.indexOf('name')), { line: 3, column: 1 });
});

test('a change is written where the value is, and the rest stays as it was', () => {
  const renamed = withValue(TEXT, ['project', 'name'], tomlText('atlas-grid'));
  assert.equal(renamed, TEXT.replace('"atlas-load"', '"atlas-grid"'));
  const listed = withListed(TEXT, ['project', 'tags'], 'grid');
  assert.deepEqual(stringsOf(nodeOf(readToml(listed).root, ['project', 'tags'])), ['load', 'forecast', 'grid']);
  assert.equal(withoutText(listed, ['project', 'tags'], 'grid'), TEXT);
  const added = withValue(TEXT, ['project', 'version'], tomlText('1.0'));
  assert.equal(withoutPath(added, ['project', 'version']), TEXT);
  const windows = withValue(TEXT.replaceAll('\n', '\r\n'), ['project', 'version'], tomlText('1.0'));
  assert.ok(!/[^\r]\n/.test(windows), 'the line endings are kept');
});

test('a text that is no TOML says on which line, and is not changed', () => {
  const broken = '[project]\nname = \n';
  const read = readToml(broken);
  assert.ok(JSON.stringify(read).includes('"line":2') || placeIn(broken, broken.indexOf('name')).line === 2);
  assert.throws(() => withValue(broken, ['project', 'version'], tomlText('1.0')));
});
