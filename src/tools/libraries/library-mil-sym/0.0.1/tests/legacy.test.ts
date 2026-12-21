/* Letter codes of 15 characters (APP-6B, MIL-STD-2525B and C) drawn as the numeric code of the same symbol
   (legacy/convert.ts): the table is Esri's, unchanged, and table.ts says what it says; each character of a letter code
   lands in its place of the numeric code; a symbol the table does not know is drawn as the nearest one it does. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { letterCodes, numericOf } from '../legacy/convert';
import { C_NAMES } from '../legacy/names';
import { C_TO_D } from '../legacy/table';
import { drawnCode } from '../public';
import { symbolInfo, symbolPicture } from '../client/public';

const FOLDER = 'src/tools/libraries/library-mil-sym/0.0.1/legacy/';
const sha = (file: string): string =>
  createHash('sha256')
    .update(readFileSync(FOLDER + file))
    .digest('hex');

test('the table and its licence are the files PROVENANCE.md names, byte for byte', () => {
  const provenance = readFileSync(FOLDER + 'PROVENANCE.md', 'utf8');
  for (const file of ['All_ID_Mapping_Latest.csv', 'LICENSE']) {
    assert.ok(provenance.includes(`| \`${file}\` | \`${sha(file)}\` |`), `${file} is not the file PROVENANCE.md names`);
  }
  assert.match(readFileSync(FOLDER + 'LICENSE', 'utf8'), /^Apache License - 2\.0/);
});

test('table.ts says what the table says: each code it gives a symbol of 2525D, the one of 2525C where it gives two', () => {
  const rows = readFileSync(FOLDER + 'All_ID_Mapping_Latest.csv', 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map(line => line.split(','));
  const modifier = (value: string, sector: string): string =>
    /^\d{5}$/.test(value) && value[4] === sector ? value.slice(2, 4) : '00';
  const made: Record<string, string> = {};
  const names: Record<string, string> = {};
  const standards: Record<string, string> = {};
  for (const [, name = '', key = '', main = '', one = '', two = '', , , , standard = ''] of rows) {
    if (key.length !== 10 || !/^\d{8}$/.test(main)) {
      continue;
    }
    if (key in made && !(standards[key] === 'B2' && standard !== 'B2')) {
      continue;
    }
    made[key] = main + modifier(one, '1') + modifier(two, '2');
    names[key] = name;
    standards[key] = standard;
  }
  assert.ok(Object.keys(made).length > 1900);
  assert.deepEqual(C_TO_D, made);
  /* names.ts names each code of table.ts as the same row does */
  assert.deepEqual(C_NAMES, names);
});

test('each character of a letter code lands in its place of the numeric code', () => {
  /* friendly infantry, present, platoon */
  assert.deepEqual(numericOf('SFGPUCI----D---'), { code: '10031000141211000000', exact: true });
  /* hostile armour, headquarters */
  assert.equal(numericOf('SHGPUCA---A----')?.code, '10061002001205000000');
  /* friendly armoured infantry, company: its modifier is the second of the numeric code */
  assert.equal(numericOf('SFGPUCIZ---E---')?.code, '10031000151211020000');
  /* an exercise friend that is planned, a task force at battalion */
  assert.equal(numericOf('SDGAUCI---EF---')?.code, '10131014161211000000');
  /* towed, on a mobility of its own */
  assert.equal(numericOf('SFGPEVAA--MS---')?.code.slice(6, 10), '0035');
  /* a neutral carrier at sea, a friendly satellite, a forward line of troops, lower case */
  assert.equal(numericOf('SNSPCLCV-------')?.code, '10043000001201000000');
  assert.equal(numericOf('sfpps----------')?.code, '10030500001107000000');
  assert.equal(numericOf('GFGPGLF-------X')?.code, '10032500001401010000');
});

test('a symbol the table does not know is drawn as the nearest one it does, and a code with none is not drawn', () => {
  assert.deepEqual(numericOf('SFGPUCIQQQ-----'), { code: '10031000001211000000', exact: false });
  assert.equal(numericOf('QFGPUCI--------'), undefined);
  assert.equal(numericOf('SFGPUCI'), undefined);
  assert.equal(drawnCode('app6b', '10031000001211000000'), undefined);
  assert.equal(drawnCode('app6a', 'SFGPUCI--------'), undefined);
  assert.equal(drawnCode('app6d', '10031000001211000000'), '10031000001211000000');
});

test('letter codes of APP-6B are drawn with the picture and the name of their APP-6D symbol', async () => {
  const infantry = await symbolInfo('app6b', 'SFGPUCI----D---');
  assert.deepEqual([infantry.name, infantry.drawn, infantry.standard], ['Infantry', true, 'APP-6B']);
  const picture = await symbolPicture('app6b', 'SFGPUCI----D---', {}, 40);
  assert.equal(picture?.svg, (await symbolPicture('app6d', '10031000141211000000', {}, 40))?.svg);
  /* a forward line of troops of 2525D's first edition is the one the library knows */
  assert.equal((await symbolInfo('app6b', 'GFGPGLF-------X')).name, 'Forward Line of Troops');
  /* most of the table is drawn: what is not is a symbol the library has no edition of */
  const codes = letterCodes();
  let drawn = 0;
  for (const { letters } of codes) {
    if ((await symbolInfo('app6b', letters)).drawn) {
      drawn++;
    }
  }
  assert.ok(drawn / codes.length > 0.85, `only ${drawn} of ${codes.length} letter codes are drawn`);
});
