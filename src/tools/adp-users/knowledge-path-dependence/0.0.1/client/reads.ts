/* What keeps the path dependency graph's tool from reading a document: its steps, its ways and what gives it gravity,
   each a list that is there, each entry with an id and what it needs, and each number within its bounds. */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';
import { HAPPENED, LEAST, MOST } from '../disk/values';

const percent = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'number' && value >= LEAST && value <= MOST
    ? undefined
    : `${path} is not a number from ${LEAST} to ${MOST}`;

const step = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    maybe(members.when, `${at}.when`, text),
    maybe(members.note, `${at}.note`, text),
    maybe(members.icon, `${at}.icon`, text),
  ),
);
const way = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    needed(members.happened, `${at}.happened`, oneOf(...HAPPENED)),
    needed(members.pull, `${at}.pull`, percent),
    needed(members.distance, `${at}.distance`, percent),
    maybe(members.name, `${at}.name`, text),
    maybe(members.note, `${at}.note`, text),
    maybe(members.icon, `${at}.icon`, text),
  ),
);
const hold = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.step, `${at}.step`, text),
    needed(members.strength, `${at}.strength`, percent),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    maybe(members.note, `${at}.note`, text),
    maybe(members.icon, `${at}.icon`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.steps, 'steps', list(step)),
    needed(doc.ways, 'ways', list(way)),
    needed(doc.gravity, 'gravity', list(hold)),
    notesOf(doc),
  ),
);
