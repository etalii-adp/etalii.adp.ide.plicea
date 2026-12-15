/* The text modifiers of a symbol as fields of their own (Peter, 2026-12-15): each typed as what it holds, and a
   date-time group read from and written as the date and time a browser picks. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dtgOf, localOf, modifierField, modifierFieldsOf, modifierRefused, MODIFIERS_ALWAYS } from '../public';

test('the fields of a symbol are the modifiers it takes and the ones it has, in one order', () => {
  const fields = modifierFieldsOf(['Z', 'T', 'A', 'W', 'S'], ['G']).map(one => one.letter);
  assert.deepEqual(fields, ['T', 'Z', 'W', 'G']);
  assert.equal(modifierField('t')?.label, 'Designation of unit/subunit');
});

test('every modifier Peter named is a field of its own, typed as what it holds', () => {
  const named = MODIFIERS_ALWAYS.map(letter => [modifierField(letter)?.label, modifierField(letter)?.input.kind]);
  assert.deepEqual(named, [
    ['Designation of unit/subunit', 'text'],
    ['Type', 'text'],
    ['Quantity of equipment', 'number'],
    ['Speed', 'number'],
    ['Course', 'number'],
    ['Altitude/Depth (m)', 'number'],
    ['Date & time', 'time'],
    ['Staff comments', 'text'],
    ['Additional information', 'text'],
  ]);
  assert.equal(modifierField('AS')?.input.kind, 'country');
  assert.equal(modifierRefused(modifierField('AS')!, 'NLD'), undefined);
  assert.match(modifierRefused(modifierField('AS')!, 'Netherlands') ?? '', /three capital letters/);
  assert.match(modifierRefused(modifierField('X')!, 'FL300') ?? '', /a number/);
});

test('a value is refused where it is not what the field holds', () => {
  const course = modifierField('Q')!;
  assert.equal(modifierRefused(course, '90'), undefined);
  assert.match(modifierRefused(course, '360') ?? '', /from 0 to 359/);
  assert.match(modifierRefused(course, '9.5') ?? '', /whole number/);
  assert.match(modifierRefused(modifierField('T')!, 'a;b') ?? '', /separates the modifiers/);
  assert.match(modifierRefused(modifierField('F')!, '*') ?? '', /one of \+, -, ±/);
  assert.equal(modifierRefused(modifierField('W')!, '151200ZDEC2026'), undefined);
  assert.match(modifierRefused(modifierField('W')!, '2026-12-15') ?? '', /date-time group/);
});

test('a date-time group goes to and from the date and time a browser picks', () => {
  assert.equal(dtgOf('2026-12-15T12:00'), '151200ZDEC2026');
  assert.equal(localOf('151200ZDEC2026'), '2026-12-15T12:00');
  assert.equal(localOf('010930ZJAN27'), '2027-01-01T09:30');
  assert.equal(localOf('not a group'), '');
  assert.equal(dtgOf(''), '');
});
