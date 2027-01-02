/* What keeps the socio-technical configuration's tool from reading a document: its rings, segments, topics, elements
   and likenesses, each a list that is there, each entry with an id and what it needs, a color and a state that are
   known, and the topics of an element a list of texts. */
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
import { COLORS, STATES } from '../disk/values';

const ring = object((members, at) =>
  first(needed(members.id, `${at}.id`, text), needed(members.name, `${at}.name`, text)),
);
const segment = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.ring, `${at}.ring`, text),
  ),
);
const topic = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.color, `${at}.color`, oneOf(...COLORS)),
    maybe(members.x, `${at}.x`, number),
    maybe(members.y, `${at}.y`, number),
    maybe(members.note, `${at}.note`, text),
    maybe(members.icon, `${at}.icon`, text),
  ),
);
const element = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.in, `${at}.in`, text),
    needed(members.state, `${at}.state`, oneOf(...STATES)),
    needed(members.topics, `${at}.topics`, list(text)),
    maybe(members.note, `${at}.note`, text),
    maybe(members.icon, `${at}.icon`, text),
  ),
);
const alike = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.a, `${at}.a`, text),
    needed(members.b, `${at}.b`, text),
    maybe(members.why, `${at}.why`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.rings, 'rings', list(ring)),
    needed(doc.segments, 'segments', list(segment)),
    needed(doc.topics, 'topics', list(topic)),
    needed(doc.elements, 'elements', list(element)),
    needed(doc.alike, 'alike', list(alike)),
    notesOf(doc),
  ),
);
