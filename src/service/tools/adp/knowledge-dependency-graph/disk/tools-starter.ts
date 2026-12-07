/* What a new dependency graph starts with: a small document that shows what the tool is for, which a person makes
   their own. */
import type { DependencyDocument } from '../../../../../client/tools/adp/knowledge-dependency-graph/tools-document';

export const starter = (): DependencyDocument => ({
  nodes: [
    { name: 'Agree on the goal', state: 'done' },
    { name: 'Design', state: 'doing' },
    { name: 'Build the first part', state: 'todo' },
    { name: 'Build the second part', state: 'todo' },
    { name: 'Test', state: 'todo' },
    { name: 'Release', state: 'todo' },
  ],
  edges: [
    [1, 0],
    [2, 1],
    [3, 1],
    [4, 2],
    [4, 3],
    [5, 4],
  ],
});
