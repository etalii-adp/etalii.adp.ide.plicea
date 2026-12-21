/* The content dictionaries of the OpenMath Designer (format/dictionaries.ts, etalii.adp spec 122, part B): the files it
   carries are the Society's own, unchanged; each is read with its symbols, roles, descriptions and the arities its
   signatures give; the index finds symbols by name and by description, and a project's own dictionary joins it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DICTIONARIES, SIGNATURES } from '../format/cd/files';
import { carriedDictionaries, carriedIndex, indexOf, searched } from '../format/dictionaries';
import { present } from '../../../../../core/platform/present';

const FOLDER = 'src/tools/external/science-math-openmath/0.0.1/format/cd/';

test('every carried file is the one PROVENANCE.md names, byte for byte', () => {
  const rows = [...readFileSync(FOLDER + 'PROVENANCE.md', 'utf8').matchAll(/^\| ([\w.]+) \| ([0-9a-f]{64}) \|$/gm)];
  const named = new Map(rows.map(row => [present(row[1], 'row[1]'), present(row[2], 'row[2]')]));
  const carried = [
    ...Object.keys(DICTIONARIES)
      .filter(name => name !== 'plicea_sheet1')
      .map(name => `${name}.ocd`),
    ...Object.keys(SIGNATURES).map(name => `${name}.sts`),
  ];
  assert.deepEqual(carried.sort(), [...named.keys()].sort());
  for (const file of carried) {
    const sum = createHash('sha256')
      .update(readFileSync(FOLDER + file))
      .digest('hex');
    assert.equal(sum, named.get(file), file);
    const name = file.replace(/\.\w+$/, '');
    const text = file.endsWith('.ocd') ? DICTIONARIES[name] : SIGNATURES[name];
    assert.equal(text, readFileSync(FOLDER + file, 'utf8'), `${file} is imported as it is`);
  }
});

test('every carried dictionary is read, with its symbols and examples', () => {
  const read = carriedDictionaries();
  assert.equal(read.length, Object.keys(DICTIONARIES).length);
  const arith1 = present(
    read.find(one => one.name === 'arith1'),
    "read.find(one => one.name === 'arith1')",
  );
  assert.equal(arith1.status, 'official');
  assert.equal(arith1.subject, 'Arithmetic');
  const plus = present(
    arith1.symbols.find(symbol => symbol.name === 'plus'),
    "arith1.symbols.find(symbol => symbol.name === 'plus')",
  );
  assert.equal(plus.role, 'application');
  assert.match(plus.description, /commutative function plus/);
  assert.deepEqual(plus.arity, { min: 0 });
  assert.deepEqual(
    present(
      arith1.symbols.find(symbol => symbol.name === 'divide'),
      "arith1.symbols.find(symbol => symbol.name === 'divide')",
    ).arity,
    { min: 2, max: 2 },
  );
  const index = carriedIndex();
  assert.equal(present(index.symbol('fns1', 'lambda'), "index.symbol('fns1', 'lambda')").role, 'binder');
  assert.equal(present(index.symbol('nums1', 'pi'), "index.symbol('nums1', 'pi')").role, 'constant');
  assert.equal(present(index.symbol('calculus1', 'defint'), "index.symbol('calculus1', 'defint')").role, 'application');
  assert.ok(read.reduce((sum, one) => sum + one.objects.length, 0) >= 300, 'the examples and properties are found');
  assert.ok(
    read.every(one => one.symbols.length > 0 || one.name === 'altenc'),
    'no dictionary is read empty',
  );
});

test('symbols are found by name, by cd.name and by description', () => {
  const index = carriedIndex();
  assert.deepEqual(
    searched(index, 'sin', 2).map(one => `${one.cd}.${one.name}`),
    ['transc1.sin', 'transc1.sinh'],
  );
  assert.equal(
    present(searched(index, 'calculus1.defint', 1)[0], "searched(index, 'calculus1.defint', 1)[0]").name,
    'defint',
  );
  assert.ok(searched(index, 'binomial').some(one => one.cd === 'combinat1' && one.name === 'binomial'));
  assert.ok(searched(index, 'least common multiple').some(one => one.name === 'lcm'));
});

test('a dictionary of the project joins the index', () => {
  const own = `<CD xmlns="http://www.openmath.org/OpenMathCD"><CDName>my_physics1</CDName><CDStatus>private</CDStatus>
<Description>Symbols of a course.</Description>
<CDDefinition><Name>momentum</Name><Role>application</Role><Description>The momentum of a mass and a speed.</Description></CDDefinition>
</CD>`;
  const index = indexOf([own, 'no dictionary']);
  assert.equal(
    present(index.symbol('my_physics1', 'momentum'), "index.symbol('my_physics1', 'momentum')").description,
    'The momentum of a mass and a speed.',
  );
  assert.equal(
    present(index.dictionaries.get('my_physics1'), "index.dictionaries.get('my_physics1')").subject,
    'In this project',
  );
  assert.equal(present(searched(index, 'momentum')[0], "searched(index, 'momentum')[0]").cd, 'my_physics1');
});
