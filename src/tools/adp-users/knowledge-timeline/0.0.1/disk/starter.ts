/* What a new timeline starts with: a small document that shows what the tool is for, which a person makes their
   own. Its times are dates from today on, and its connections name its elements by their ids. */
import type { TimelineDocument } from '../document';
import { withShortGuids } from '../../../../../core/platform/ids';

const DAY = 86_400_000;
/* a date some weeks from today, as a timeline writes it */
const week = (ahead: number): string => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + ahead * 7 * DAY)
    .toISOString()
    .slice(0, 10);
};

/* the names below stand for ids: each document made from it gets a ShortGuid for each (src/core/platform/ids.ts) */
export const newExampleFile = (): TimelineDocument =>
  withShortGuids<TimelineDocument>(
    {
      timeline: 1,
      elements: [
        { id: 'start', label: 'Start', begin: week(0), row: 1 },
        { id: 'discover', label: 'Discover', begin: week(0), end: week(8), row: 1 },
        { id: 'first', label: 'First version', begin: week(10), end: week(22), row: 0 },
        { id: 'pilot', label: 'Pilot', begin: week(24), end: week(34), row: 0 },
        { id: 'prepare', label: 'Prepare the roll-out', begin: week(18), end: week(34), row: 2 },
        { id: 'live', label: 'Go live', begin: week(38), row: 1 },
        { id: 'everyone', label: 'Everyone', begin: week(38), end: week(56), row: 2 },
      ],
      connections: [
        { id: 'c1', from: 'start', to: 'discover' },
        { id: 'c2', from: 'discover', to: 'first' },
        { id: 'c3', from: 'discover', to: 'prepare' },
        { id: 'c4', from: 'first', to: 'pilot' },
        { id: 'c5', from: 'pilot', to: 'live', label: 'decides' },
        { id: 'c6', from: 'prepare', to: 'live' },
        { id: 'c7', from: 'live', to: 'everyone' },
      ],
    },
    ['start', 'discover', 'first', 'pilot', 'prepare', 'live', 'everyone', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'],
  );

/* What a new one starts with where the agent adds it, to fill it itself: no element and no connection. */
export const newEmptyFile = (): TimelineDocument => ({ timeline: 1, elements: [], connections: [] });
