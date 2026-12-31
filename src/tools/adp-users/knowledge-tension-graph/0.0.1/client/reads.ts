/* What keeps the tension graph's tool from reading a document: its values, parties, wishes, influences and attempts,
   each a list that is there, each entry with an id and what it needs, and each number within its bounds. */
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
import { CERTAINTIES, LEAST, MOST, MOST_ROOM, STRENGTHS } from '../disk/values';

const from =
  (least: number, most: number) =>
  (value: unknown, path: string): Fault | undefined =>
    typeof value === 'number' && value >= least && value <= most
      ? undefined
      : `${path} is not a number from ${least} to ${most}`;
const flag = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'boolean' ? undefined : `${path} is not true or false`;
const percent = from(LEAST, MOST);

const value = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.low, `${at}.low`, text),
    needed(members.high, `${at}.high`, text),
    needed(members.at, `${at}.at`, percent),
    maybe(members.decided, `${at}.decided`, flag),
  ),
);
const party = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.need, `${at}.need`, flag),
  ),
);
const wish = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.party, `${at}.party`, text),
    needed(members.value, `${at}.value`, text),
    needed(members.wants, `${at}.wants`, percent),
    needed(members.room, `${at}.room`, from(0, MOST_ROOM)),
    needed(members.strength, `${at}.strength`, from(STRENGTHS.least, STRENGTHS.most)),
    maybe(members.because, `${at}.because`, text),
  ),
);
const influence = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    needed(members.effect, `${at}.effect`, from(-MOST, MOST)),
    needed(members.certainty, `${at}.certainty`, oneOf(...CERTAINTIES)),
    maybe(members.claimed, `${at}.claimed`, text),
  ),
);
const setting = object((members, at) =>
  first(needed(members.value, `${at}.value`, text), needed(members.at, `${at}.at`, percent)),
);
const attempt = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.settings, `${at}.settings`, list(setting)),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.values, 'values', list(value)),
    needed(doc.parties, 'parties', list(party)),
    needed(doc.wishes, 'wishes', list(wish)),
    needed(doc.influences, 'influences', list(influence)),
    needed(doc.attempts, 'attempts', list(attempt)),
    notesOf(doc),
  ),
);
