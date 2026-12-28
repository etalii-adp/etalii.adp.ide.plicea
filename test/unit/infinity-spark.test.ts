/* The infinity spark of the tool kit (src/core/client/portal/tool/kit/pictures/infinity-spark.tsx, Peter 2026-12-17): a
   spark draws an infinity sign whose shape keeps changing at a steady speed, differently for every seed, inside its
   square. These tests hold its path to that, and the agent to drawing it in place of the three dots and the blinking caret it had. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { freshSeed, SIDE, sparkPath, STEPS } from '../../src/core/client/portal/tool/kit/pictures/infinity-spark-path';

const distance = (a: [number, number], b: [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('the path stays inside its square, with room for the spark', () => {
  for (const seed of [1, 42, 123456789, 2147483646]) {
    const path = sparkPath(seed);
    for (let step = 0; step < STEPS; step += 0.25) {
      const [x, y] = path(step);
      assert(x >= 8 && x <= SIDE - 8 && y >= 8 && y <= SIDE - 8, `seed ${seed} leaves the square at step ${step}`);
    }
  }
});

test('one seed draws the same path, and two seeds draw different ones', () => {
  const one = sparkPath(7);
  const again = sparkPath(7);
  const other = sparkPath(8);
  let apart = 0;
  for (let step = 0; step < STEPS; step += 10) {
    assert.deepEqual(one(step), again(step));
    apart = Math.max(apart, distance(one(step), other(step)));
  }
  assert(apart > 5, 'two seeds draw the same infinity');
});

test('the spark moves at a mostly steady speed and never jumps', () => {
  const path = sparkPath(99);
  const speeds: number[] = [];
  for (let step = 0; step < STEPS; step += 0.5) {
    speeds.push(distance(path(step), path(step + 0.5)));
  }
  const mean = speeds.reduce((a, b) => a + b) / speeds.length;
  assert(Math.max(...speeds) < mean * 4, 'the spark jumps');
  assert(Math.min(...speeds) > 0, 'the spark stands still');
});

test('the shape keeps changing: a lap later the spark is somewhere else', () => {
  const path = sparkPath(5);
  const lap = STEPS / 40;
  let moved = 0;
  for (let step = 0; step < lap; step++) {
    moved = Math.max(moved, distance(path(step), path(step + 10 * lap)));
  }
  assert(moved > 3, 'the infinity keeps its shape');
});

test('every appearance takes a seed of its own', () => {
  const seeds = new Set(Array.from({ length: 50 }, freshSeed));
  assert(seeds.size > 45);
  for (const seed of seeds) {
    assert(Number.isInteger(seed) && seed >= 1 && seed < 2147483647);
  }
});

test('the agent draws the infinity spark while it works, in place of the dots and the caret', () => {
  const window = readFileSync('src/tools/ide/ide-agent/0.0.1/client/window.tsx', 'utf8');
  assert.match(window, /<InfinitySpark\b/);
  assert.doesNotMatch(window, /ag-dots/);
  const sheet = readFileSync('src/core/client/portal/ide/css/agent.css', 'utf8');
  assert.doesNotMatch(sheet, /ag-dots/);
  /* nor a blinking caret after the answer that comes in: the spark works under it, in the accent the caret had */
  assert.doesNotMatch(sheet, /ag-caret/);
  assert.match(sheet, /\.ag-spark\s*\{\s*color:\s*var\(--accent\)/);
  assert.equal(window.match(/<InfinitySpark\b/g)?.length, 2);
});

test('while the IDE waits for its project, the document area shows the spark as its splash, with a white border and no text', () => {
  const skeleton = readFileSync('src/core/client/portal/ide/window/skeleton.tsx', 'utf8');
  assert.match(skeleton, /<InfinitySpark class="skel-splash" size=\{128\} edge="#ffffff"/);
  const spark = readFileSync('src/core/client/portal/tool/kit/pictures/infinity-spark.tsx', 'utf8');
  assert.match(spark, /edge\?: string/);
  const sheet = readFileSync('src/core/client/portal/ide/css/shell.css', 'utf8');
  assert.match(sheet, /\.skel-doc \.skel-splash \{\s*color: #1a6fc4;/);
});
