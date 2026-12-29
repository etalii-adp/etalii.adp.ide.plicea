/* What a new calendar starts with: a few entries from the day it is made, which overlap, recur and take entire days,
   and which a person makes their own. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { CalendarDocument } from '../document';
import { emptyCalendar } from './file';
import { DAY, nowHere, weekOf, writtenSpan } from './days';

const HOUR = 60;

export const newExampleFile = (name = 'Calendar'): CalendarDocument => {
  const monday = weekOf(nowHere().day, 0);
  const timed = (day: number, from: number, to: number): { start: string; end: string } =>
    writtenSpan({ start: (monday + day) * DAY + from * HOUR, end: (monday + day) * DAY + to * HOUR, entire: false });
  return {
    header: { title: name, description: 'What happens when.' },
    intro: '',
    entries: [
      {
        id: newShortGuid(),
        title: 'Week start',
        ...timed(0, 9, 10),
        repeats: 'weekly on Monday',
        colour: 'blue',
        icon: 'users',
        tags: ['team'],
        text: 'What did we learn last week, and what comes first in this one?',
      },
      { id: newShortGuid(), title: 'Deep work', ...timed(1, 9, 12), colour: 'purple', icon: 'bulb', tags: ['focus'] },
      { id: newShortGuid(), title: 'Call a customer', ...timed(1, 10, 11), colour: 'orange', icon: 'user' },
      {
        id: newShortGuid(),
        title: 'Try-out',
        ...writtenSpan({ start: (monday + 2) * DAY, end: (monday + 4) * DAY, entire: true }),
        colour: 'green',
        icon: 'flag',
      },
    ],
  };
};

/* What a new one starts with where the agent adds it, to fill it itself: no entries. */
export const newEmptyFile = (name = 'Calendar'): CalendarDocument => ({ ...emptyCalendar(), header: { title: name } });
