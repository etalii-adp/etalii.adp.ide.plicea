import { expect, test } from 'vitest';
import { projectionOf } from '../src/projection';
import type { Region } from '../src';

const square: Region = { name: 'Square', outline: [{ longitude: 0, latitude: 0 }, { longitude: 10, latitude: 10 }] };

test('the regions are fitted into the map, with a margin, and keep their shape', () => {
  const project = projectionOf([square], 600, 190);
  const [left, bottom] = project({ longitude: 0, latitude: 0 }), [right, top] = project({ longitude: 10, latitude: 10 });
  expect(top).toBe(12);
  expect(bottom).toBe(178);
  expect(right - left).toBe(bottom - top);
});

test('north is up', () => {
  const project = projectionOf([square], 600, 190);
  expect(project({ longitude: 5, latitude: 9 })[1]).toBeLessThan(project({ longitude: 5, latitude: 1 })[1]);
});

test('a map without regions puts everything in its middle', () => {
  expect(projectionOf([], 600, 190)({ longitude: 4.9, latitude: 52.4 })).toEqual([300, 95]);
});
