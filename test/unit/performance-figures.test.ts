/* The figures of the performance measurement (test/performance/figures.mjs): the median of the rounds is told, a figure
   above its limit is marked, and two builds differ only where their rounds do not overlap. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { above, changed, figuresOf, heldBy, report, share, together } from '../performance/figures.mjs';

const seen = (inputs: number[], frames: number[]) => ({ inputs, frames, long: [] });
const round = (answer: number) => [
  { name: 'Type', figures: figuresOf(seen([answer], Array<number>(40).fill(17))), held: [] },
];

test('a share of the values is one of them, and nothing of nothing', () => {
  assert.equal(share([30, 10, 20], 0.5), 20);
  assert.equal(share([1, 2, 3, 4], 0.95), 4);
  assert.equal(share([], 0.95), 0);
});

test('a step tells only what was seen of it', () => {
  assert.deepEqual(figuresOf(seen([], [17, 50]), 120), { wait: 120, longest: 50, blocked: 0 });
  assert.deepEqual(figuresOf(seen([12], Array<number>(40).fill(17))), {
    answer: 12,
    frame: 17,
    longest: 17,
    blocked: 0,
  });
});

test('what held the long frames is added up by place, the longest first', () => {
  const script = (name: string, ms: number) => ({ name, ms, url: '', at: 0 });
  const long = [
    { blocked: 10, layout: 5, scripts: [script('a', 20), script('b', 30)] },
    { blocked: 0, layout: 0, scripts: [script('a', 25)] },
  ];
  assert.deepEqual(
    heldBy(long, one => one.name),
    [
      { place: 'a', ms: 45 },
      { place: 'b', ms: 30 },
      { place: 'styles, layout and painting', ms: 5 },
    ],
  );
});

test('the rounds are told as their median, and what a person notices is marked', () => {
  const steps = together([round(90), round(300), round(140)]);
  assert.deepEqual(steps[0]?.figures['answer'], { is: 140, from: 90, to: 300 });
  assert.deepEqual(steps.flatMap(above), ['answer']);
  assert.match(report({ about: 'A build.', steps }), /\| Type \| {2}\| \*\*140\*\* \| 17 \|/);
});

test('two builds differ only where no round of one is among those of the other, by more than two frames and a fifth', () => {
  assert.equal(changed({ is: 200, from: 190, to: 210 }, { is: 100, from: 90, to: 110 }), 100);
  assert.equal(changed({ is: 100, from: 90, to: 110 }, { is: 200, from: 190, to: 210 }), -100);
  assert.equal(changed({ is: 200, from: 105, to: 210 }, { is: 100, from: 90, to: 110 }), 0);
  assert.equal(changed({ is: 30, from: 29, to: 31 }, { is: 20, from: 19, to: 21 }), 0);
  assert.equal(changed({ is: 1150, from: 1145, to: 1155 }, { is: 1000, from: 995, to: 1005 }), 0);
  const [is, was] = [together([round(300)]), together([round(100)])];
  assert.match(report({ about: '', steps: is, against: { steps: was } }), /- Type, answer: 200 ms slower/);
  assert.match(report({ about: '', steps: is, against: { steps: is } }), /Nothing beyond the noise/);
});
