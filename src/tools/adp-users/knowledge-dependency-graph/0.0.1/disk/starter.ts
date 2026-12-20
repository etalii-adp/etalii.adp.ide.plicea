/* What a new dependency graph starts with: a small plan that shows what the tool is for, which a person makes their
   own. What depends on something stands to its left, on the rows of what it needs, as ADP's dependency graph reads. */
import type { DependencyDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): DependencyDocument =>
  withShortGuids<DependencyDocument>(
    {
      elements: [
        { id: 'release', label: 'Release', x: 0, row: 1, state: 'todo' },
        { id: 'test', label: 'Test', x: 240, row: 1, state: 'todo' },
        { id: 'build-one', label: 'Build the first part', x: 480, row: 0, state: 'todo' },
        { id: 'build-two', label: 'Build the second part', x: 480, row: 2, state: 'todo' },
        { id: 'design', label: 'Design', x: 720, row: 1, state: 'doing' },
        { id: 'goal', label: 'Agree on the goal', x: 960, row: 1, state: 'done' },
      ],
      relations: [
        { id: 'r1', from: 'release', to: 'test' },
        { id: 'r2', from: 'test', to: 'build-one' },
        { id: 'r3', from: 'test', to: 'build-two' },
        { id: 'r4', from: 'build-one', to: 'design' },
        { id: 'r5', from: 'build-two', to: 'design' },
        { id: 'r6', from: 'design', to: 'goal', label: 'follows' },
      ],
    },
    ['release', 'test', 'build-one', 'build-two', 'design', 'goal', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: no element and no relation. */
export const newEmptyFile = (): DependencyDocument => ({ elements: [], relations: [] });
