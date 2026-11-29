/* Diagram: timelines. */
import type { TimelineDocument } from '../types';
import { leadsTo, viewer } from './shared';
import { monthName, Timeline } from './timeline.tsx';

export const timelineTool = viewer<TimelineDocument>(Timeline, (doc, element, item, named) => {
  const [what, first, second] = element.split('.');
  if (what === 'm') {
    const moment = doc.moments[Number(first)];
    return moment
      ? {
          icon: 'flag',
          title: moment.name,
          subtitle: 'Moment',
          groups: [
            [
              'Moment',
              [
                ['Name', moment.name],
                ['At', monthName(moment.at, true)],
                ['In', item.name],
              ],
            ],
            leadsTo(named(moment.link)),
          ],
        }
      : null;
  }
  const lane = doc.lanes[Number(first)];
  const period = lane?.periods[Number(second)];
  return period
    ? {
        icon: 'timeline',
        title: period.name,
        subtitle: 'Period',
        groups: [
          [
            'Period',
            [
              ['Name', period.name],
              ['Lane', lane.name],
              ['From', monthName(period.from, true)],
              ['To', monthName(period.to, true)],
              ['In', item.name],
            ],
          ],
          leadsTo(named(period.link)),
        ],
      }
    : null;
});
