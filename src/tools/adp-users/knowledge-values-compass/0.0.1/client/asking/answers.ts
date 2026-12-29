/* The answers a comparison of two values can be given, as the questions and the Properties offer them: each as seen
   from the first of the two. */
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import type { CompassComparison, CompassDocument, CompassScale, CompassVerdict } from '../../document';
import { weigh } from '../../format/operations';

export type Answer = 'much' | 'more' | 'equal' | 'less' | 'muchLess' | 'skipped';
/** What can be answered on a scale, from the first of the two values to the second. */
export const ANSWERS: Readonly<Record<CompassScale, readonly Answer[]>> = {
  choice: ['more', 'less'],
  degrees: ['much', 'more', 'equal', 'less', 'muchLess'],
};
export const SAID: Readonly<Record<Answer, string>> = {
  much: 'Matters much more',
  more: 'Matters more',
  equal: 'Matters as much',
  less: 'Matters less',
  muchLess: 'Matters much less',
  skipped: 'Skipped',
};
const VERDICT: Readonly<Record<Answer, CompassVerdict>> = {
  much: 'much',
  more: 'more',
  equal: 'equal',
  less: 'more',
  muchLess: 'much',
  skipped: 'skipped',
};
/** Records an answer. */
export const answer = (doc: CompassDocument, one: string, other: string, given: Answer): string =>
  given === 'less' || given === 'muchLess'
    ? weigh(doc, one, other, VERDICT[given])
    : weigh(doc, other, one, VERDICT[given]);
/** What was answered, as seen from a value. */
export function answered({ from, by }: DeepReadonly<CompassComparison>, seenFrom: string): Answer {
  if (by === 'equal' || by === 'skipped' || from !== seenFrom) {
    return by;
  }
  return by === 'much' ? 'muchLess' : 'less';
}
