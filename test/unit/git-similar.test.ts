/* How much of one text another holds, as git measures it to find a file that was renamed or moved (FR-029). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linesOf, similarity, SIMILAR_ENOUGH } from '../../src/core/git/diff/similar';

const alike = (first: string, second: string): number => similarity(linesOf(first), linesOf(second));

test('a text is the same as itself, whatever its lines end in, and nothing like a text it shares nothing with', () => {
  const steps = 'one\ntwo\nthree\nfour\n';
  assert.equal(alike(steps, steps), 1);
  assert.equal(alike(steps, steps.replaceAll('\n', '\r\n')), 1);
  assert.equal(alike(steps, 'five\nsix\nseven\neight\n'), 0);
});

test('a text that changed a little is like enough, one that changed most of its lines is not', () => {
  const steps = 'one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\n';
  assert.ok(alike(steps, steps.replace('eight', 'eight, and nine')) >= SIMILAR_ENOUGH);
  assert.ok(alike(steps, 'one\ntwo\n3\n4\n5\n6\n7\n8\n') < SIMILAR_ENOUGH);
  /* a line twice in the one and once in the other counts once */
  assert.ok(alike('same\nsame\n', 'same\nother\n') < 1);
  /* sizes too far apart are not compared */
  assert.equal(alike('one\n', steps), 0);
});
