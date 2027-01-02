/* What keeps the tool from reading a target audience personas diagram: its topics, personas, opinions, entries and
   texts, each a list that is there, and each of them with what it needs. */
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
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';
import { COLORS, SORTS } from '../disk/values';

const placed = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    maybe(members.color, `${at}.color`, oneOf(...COLORS)),
    maybe(members.icon, `${at}.icon`, text),
  ),
);
const opinion = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.persona, `${at}.persona`, text),
    needed(members.topic, `${at}.topic`, text),
    maybe(members.name, `${at}.name`, text),
    maybe(members.color, `${at}.color`, oneOf(...COLORS)),
  ),
);
const aspect = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.of, `${at}.of`, oneOf(...SORTS)),
    needed(members.name, `${at}.name`, text),
  ),
);
const written = object((members, at) =>
  first(
    needed(members.of, `${at}.of`, text),
    needed(members.aspect, `${at}.aspect`, text),
    needed(members.text, `${at}.text`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.topics, 'topics', list(placed)),
    needed(doc.personas, 'personas', list(placed)),
    needed(doc.opinions, 'opinions', list(opinion)),
    needed(doc.aspects, 'aspects', list(aspect)),
    needed(doc.texts, 'texts', list(written)),
    notesOf(doc),
  ),
);
