/* What a new timeline starts with: a small document that shows what the tool is for, which a person makes their
   own. */
import { month } from '../../../../../client/tools/starting';
import type { TimelineDocument } from '../../../../../client/tools/adp/knowledge-timeline/tools-document';

export const starter = (): TimelineDocument => ({
  elements: [
    { name: 'Start', begin: month(0), row: 1 },
    { name: 'Discover', begin: month(0), end: month(2), row: 1 },
    { name: 'First version', begin: month(3), end: month(5), row: 0 },
    { name: 'Pilot', begin: month(6), end: month(8), row: 0 },
    { name: 'Prepare the roll-out', begin: month(4), end: month(8), row: 2 },
    { name: 'Go live', begin: month(9), row: 1 },
    { name: 'Everyone', begin: month(9), end: month(13), row: 2 },
  ],
  relations: [
    { from: 0, to: 1 },
    { from: 1, to: 2 },
    { from: 1, to: 4 },
    { from: 2, to: 3 },
    { from: 3, to: 5, label: 'decides' },
    { from: 4, to: 5 },
    { from: 5, to: 6 },
  ],
});
