/* How an entry recurs (format/repeats.ts, format/occurrences.ts): the words of a rule, and the days it comes to. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CalendarEntry } from '../document';
import { DAY, dayText, momentText, readDay, readMoment, weekOf, weekdayOf } from '../disk/days';
import { nextOf, occurrencesOf } from '../format/occurrences';
import { readRule, ruleText } from '../format/repeats';
import { matches } from '../format/search';
import { present } from '../../../../../core/platform/present';

const day = (text: string): number => present(readDay(text), text);
const entry = (start: string, repeats: string, more: Partial<CalendarEntry> = {}): CalendarEntry => ({
  id: 'e',
  title: 'E',
  start,
  end: start,
  repeats,
  ...more,
});
const on = (one: CalendarEntry, from: string, to: string): string[] =>
  occurrencesOf(one, day(from), day(to) + 1).map(time => dayText(time.day));

test('a rule reads back as it was written, and is understood as a person types it', () => {
  for (const text of [
    'daily',
    'every 3 days',
    'weekly on Monday, Wednesday until 2027-03-01',
    'every 2 weeks on Friday for 5 times',
    'monthly',
    'monthly on the last Friday',
    'every 3 months on the second Tuesday',
    'yearly until 2030-01-01',
  ]) {
    assert.equal(ruleText(present(readRule(text), text)), text);
  }
  assert.equal(ruleText(present(readRule('Every week on wed and mon'), 'it')), 'weekly on Monday, Wednesday');
  for (const wrong of [
    '',
    'often',
    'every 0 days',
    'weekly on Blursday',
    'daily on Monday',
    'daily until soon',
    'monthly on the fifth Monday',
  ]) {
    assert.equal(readRule(wrong), undefined, wrong);
  }
});

test('an entry recurs on the days that fit its rule', () => {
  assert.deepEqual(on(entry('2027-01-04', 'weekly on Monday, Thursday'), '2027-01-01', '2027-01-15'), [
    '2027-01-04',
    '2027-01-07',
    '2027-01-11',
    '2027-01-14',
  ]);
  assert.deepEqual(on(entry('2027-01-06', 'every 2 weeks on Monday, Wednesday'), '2027-01-01', '2027-01-31'), [
    '2027-01-06',
    '2027-01-18',
    '2027-01-20',
  ]);
  assert.deepEqual(on(entry('2027-01-31', 'monthly'), '2027-01-01', '2027-05-31'), [
    '2027-01-31',
    '2027-03-31',
    '2027-05-31',
  ]);
  assert.deepEqual(on(entry('2027-01-29', 'monthly on the last Friday'), '2027-02-01', '2027-04-30'), [
    '2027-02-26',
    '2027-03-26',
    '2027-04-30',
  ]);
  assert.deepEqual(on(entry('2024-02-29', 'yearly'), '2025-01-01', '2032-12-31'), ['2028-02-29', '2032-02-29']);
  assert.deepEqual(on(entry('2027-01-01', 'daily for 3 times'), '2027-01-02', '2027-02-01'), [
    '2027-01-02',
    '2027-01-03',
  ]);
  assert.deepEqual(on(entry('2020-01-01', 'daily until 2027-01-02'), '2027-01-01', '2027-01-09'), [
    '2027-01-01',
    '2027-01-02',
  ]);
  assert.deepEqual(on(entry('2027-01-01', 'daily', { skips: ['2027-01-02'] }), '2027-01-01', '2027-01-03'), [
    '2027-01-01',
    '2027-01-03',
  ]);
});

test('a time that lasts into the days that are asked for is one of them, and one that ends as they start is not', () => {
  const night = entry('2027-01-04 22:00', 'daily', { end: '2027-01-05 06:00' });
  assert.deepEqual(on(night, '2027-01-06', '2027-01-06'), ['2027-01-05', '2027-01-06']);
  const evening = entry('2027-01-04 22:00', '', { end: '2027-01-05 00:00' });
  assert.deepEqual(on(evening, '2027-01-05', '2027-01-05'), []);
  const trip = entry('2027-01-01', '', { end: '2027-01-10' });
  assert.deepEqual(on(trip, '2027-01-09', '2027-01-20'), ['2027-01-01']);
});

test('the next time of an entry is found, or the last of one that is over', () => {
  assert.equal(nextOf(entry('2020-02-29', 'yearly'), day('2027-01-01'))?.day, day('2028-02-29'));
  assert.equal(nextOf(entry('2020-01-01', 'daily for 3 times'), day('2027-01-01'))?.day, day('2020-01-03'));
  assert.equal(nextOf(entry('2030-01-01', ''), day('2027-01-01'))?.day, day('2030-01-01'));
});

test('days and times read as they are written, and a week starts on the day it is set to', () => {
  assert.equal(readDay('2027-02-29'), undefined);
  assert.equal(dayText(day('1969-12-31')), '1969-12-31');
  const late = present(readMoment('2027-01-04 24:00'), 'midnight');
  assert.equal(momentText(late.day * DAY + (late.minute ?? 0)), '2027-01-05 00:00');
  assert.equal(readMoment('2027-01-04 25:00'), undefined);
  assert.equal(weekdayOf(day('2027-01-04')), 0);
  assert.equal(dayText(weekOf(day('2027-01-10'), 0)), '2027-01-04');
  assert.equal(dayText(weekOf(day('2027-01-10'), 6)), '2027-01-10');
  assert.equal(dayText(weekOf(day('2027-01-04'), 5)), '2027-01-02');
});

test('a search takes every word, and a tag by its start', () => {
  const one = entry('2027-01-04', '', { title: 'Site visit', text: 'North substation', tags: ['field'] });
  for (const words of ['', 'visit north', '#fie', 'SITE #field', 'field']) {
    assert.ok(matches(one, words), words);
  }
  for (const words of ['south', '#north', 'visit south']) {
    assert.ok(!matches(one, words), words);
  }
});
