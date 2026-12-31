/* What keeps the tool from reading a values compass: what it asks, and its values and comparisons, each a list that is
   there, each entry with an id and what it needs. */
import {
  document,
  first,
  list,
  maybe,
  needed,
  object,
  oneOf,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';
import { REFLECT, SCALES, TEXTS, VERDICTS } from '../disk/values';

const count = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= REFLECT.least && value <= REFLECT.most
    ? undefined
    : `${path} is not a whole number from ${REFLECT.least} to ${REFLECT.most}`;
const value = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    ...TEXTS.map(one => maybe(members[one], `${at}.${one}`, text)),
  ),
);
const comparison = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    needed(members.by, `${at}.by`, oneOf(...VERDICTS)),
    maybe(members.because, `${at}.because`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.scale, 'scale', oneOf(...SCALES)),
    needed(doc.reflect, 'reflect', count),
    needed(doc.values, 'values', list(value)),
    needed(doc.comparisons, 'comparisons', list(comparison)),
    notesOf(doc),
  ),
);
