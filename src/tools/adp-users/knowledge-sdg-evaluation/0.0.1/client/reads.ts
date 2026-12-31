/* What keeps the SDG evaluation's tool from reading a document: its passages, verdicts, tensions and targets, each a list
   that is there, each entry with what it needs, and each number within its bounds. */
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
import { DIRECTIONS, MOST_SCORE, SUBSTANCES } from '../disk/values';

const flag = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'boolean' ? undefined : `${path} is not true or false`;
const page = (value: unknown, path: string): Fault | undefined =>
  Number.isInteger(value) && Number(value) > 0 ? undefined : `${path} is not the number of a page`;
const score = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'number' && Math.abs(value) <= MOST_SCORE
    ? undefined
    : `${path} is not a number from -${MOST_SCORE} to ${MOST_SCORE}`;

const passage = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.quote, `${at}.quote`, text),
    maybe(members.page, `${at}.page`, page),
    maybe(members.before, `${at}.before`, text),
    maybe(members.after, `${at}.after`, text),
  ),
);
const verdict = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.passage, `${at}.passage`, text),
    needed(members.target, `${at}.target`, text),
    needed(members.direction, `${at}.direction`, oneOf(...DIRECTIONS)),
    maybe(members.substance, `${at}.substance`, oneOf(...SUBSTANCES)),
    maybe(members.reason, `${at}.reason`, text),
    maybe(members.missing, `${at}.missing`, text),
    maybe(members.by, `${at}.by`, text),
    maybe(members.proposed, `${at}.proposed`, flag),
    maybe(members.accepted, `${at}.accepted`, text),
  ),
);
const without = object((members, at) =>
  first(
    needed(members.target, `${at}.target`, text),
    maybe(members.by, `${at}.by`, text),
    maybe(members.proposed, `${at}.proposed`, flag),
  ),
);
const linked = object((members, at) =>
  first(needed(members.target, `${at}.target`, text), needed(members.id, `${at}.id`, text)),
);
const tension = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.a, `${at}.a`, text),
    needed(members.b, `${at}.b`, text),
    needed(members.score, `${at}.score`, score),
    maybe(members.reason, `${at}.reason`, text),
    maybe(members.source, `${at}.source`, text),
    maybe(members.by, `${at}.by`, text),
    maybe(members.proposed, `${at}.proposed`, flag),
    maybe(members.accepted, `${at}.accepted`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.document, 'document', text),
    needed(doc.passages, 'passages', list(passage)),
    needed(doc.verdicts, 'verdicts', list(verdict)),
    needed(doc.noConnection, 'noConnection', list(without)),
    needed(doc.linkedTargets, 'linkedTargets', list(linked)),
    needed(doc.tensions, 'tensions', list(tension)),
    notesOf(doc),
  ),
);
