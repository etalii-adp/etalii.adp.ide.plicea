/* What is wrong in a hype cycle graph's .ghg: trends over months on rows with how many phases they show, triggers at a
   month, and influences from a trend or a trigger to a trend, by their places in their lists. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  checked,
  isObject,
  listOf,
  objectOf,
  outOfRange,
  text,
  textLike,
  whole,
  wholeFrom,
} from '../../../../../../core/platform/service/checking';

/* a month, as 2027-03 */
const month = textLike('a month, as 2027-03', /^-?\d{4,}-\d{2}$/);

const trend = objectOf(
  {
    id: text,
    name: text,
    start: month,
    stop: month,
    row: whole,
    phases: wholeFrom(1, 4),
    peakEnd: month,
    troughEnd: month,
    slopeEnd: month,
    tags: listOf(text),
    description: text,
    link: text,
  },
  ['name', 'start', 'stop', 'row', 'phases'],
);
const trigger = objectOf({ id: text, name: text, at: month, row: whole, link: text }, ['name', 'at', 'row']);
const influence = objectOf({ trend: whole, trigger: whole, to: whole }, ['to']);

export const checks: DocumentChecks = ({ document }) =>
  checked(
    document,
    objectOf({ trends: listOf(trend), triggers: listOf(trigger), influences: listOf(influence) }, [
      'trends',
      'triggers',
      'influences',
    ]),
    (doc, found) => {
      const trends = Array.isArray(doc.trends) ? doc.trends.length : 0;
      const triggers = Array.isArray(doc.triggers) ? doc.triggers.length : 0;
      outOfRange(doc.influences, 'influences', 'trend', trends, found, 'trend');
      outOfRange(doc.influences, 'influences', 'trigger', triggers, found, 'trigger');
      outOfRange(doc.influences, 'influences', 'to', trends, found, 'trend');
      (Array.isArray(doc.influences) ? doc.influences : []).forEach((one: unknown, at) => {
        if (isObject(one) && (one.trend === undefined) === (one.trigger === undefined)) {
          found.push(`influences[${at}] comes from neither or both a trend and a trigger: it comes from one`);
        }
      });
      (Array.isArray(doc.trends) ? doc.trends : []).forEach((one: unknown, at) => {
        if (isObject(one) && typeof one.start === 'string' && typeof one.stop === 'string' && one.stop < one.start) {
          found.push(`trends[${at}] stops before it starts`);
        }
      });
    },
  );
