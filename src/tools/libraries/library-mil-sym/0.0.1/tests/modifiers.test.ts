/* The text modifiers of a symbol as fields of their own (Peter, 2026-12-15): each typed as what it holds, and a
   date-time group read from and written as the date and time a browser picks. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dtgOf, localOf, modifierField, modifierFieldsOf, modifierRefused, MODIFIERS_ALWAYS } from '../public';
import { present } from '../../../../../core/platform/present';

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
    ['Altitude/Depth', 'number'],
    ['Date & time', 'time'],
    ['Staff comments', 'text'],
    ['Additional information', 'text'],
  ]);
  assert.equal(modifierField('AS')?.input.kind, 'country');
  assert.equal(modifierRefused(present(modifierField('AS'), "modifierField('AS')"), 'NLD'), undefined);
  assert.match(
    modifierRefused(present(modifierField('AS'), "modifierField('AS')"), 'Netherlands') ?? '',
    /three capital letters/,
  );
  assert.match(modifierRefused(present(modifierField('X'), "modifierField('X')"), 'FL300') ?? '', /a number/);
});

test('a value is refused where it is not what the field holds', () => {
  const course = present(modifierField('Q'), "modifierField('Q')");
  assert.equal(modifierRefused(course, '90'), undefined);
  assert.match(modifierRefused(course, '361') ?? '', /from 0 to 360/);
  assert.match(modifierRefused(course, '9.5') ?? '', /whole number/);
  assert.match(
    modifierRefused(present(modifierField('T'), "modifierField('T')"), 'a;b') ?? '',
    /separates the modifiers/,
  );
  assert.match(modifierRefused(present(modifierField('F'), "modifierField('F')"), '*') ?? '', /one of \+, -, ±/);
  assert.equal(modifierRefused(present(modifierField('W'), "modifierField('W')"), '151200ZDEC2026'), undefined);
  assert.match(
    modifierRefused(present(modifierField('W'), "modifierField('W')"), '2026-12-15') ?? '',
    /date-time group/,
  );
});

test('a date-time group goes to and from the date and time a browser picks', () => {
  assert.equal(dtgOf('2026-12-15T12:00'), '151200ZDEC2026');
  assert.equal(localOf('151200ZDEC2026'), '2026-12-15T12:00');
  assert.equal(localOf('010930ZJAN27'), '2027-01-01T09:30');
  assert.equal(localOf('not a group'), '');
  assert.equal(dtgOf(''), '');
});
