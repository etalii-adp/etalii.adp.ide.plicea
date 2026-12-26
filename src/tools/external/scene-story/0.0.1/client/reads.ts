/* What keeps the Scene Story's tool from reading a document: its header, and shots, interactions and effects that each
   have an id and a name. A camera or a prim the scene does not have, and a kind of effect that is none, are no fault
   here: they are read, and listed in the Problems (the story's checks in the scene library). */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  text,
} from '../../../../../core/platform/client/reading';

const shot = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.camera, `${at}.camera`, text),
    maybe(members.from, `${at}.from`, number),
    maybe(members.to, `${at}.to`, number),
    maybe(members.seconds, `${at}.seconds`, number),
    maybe(members.caption, `${at}.caption`, text),
  ),
);
const interaction = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.on, `${at}.on`, text),
    maybe(members.does, `${at}.does`, text),
    maybe(members.shot, `${at}.shot`, text),
    maybe(members.text, `${at}.text`, text),
  ),
);
const effect = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.kind, `${at}.kind`, text),
    maybe(members.on, `${at}.on`, text),
    maybe(members.color, `${at}.color`, text),
    maybe(members.size, `${at}.size`, number),
    maybe(members.shots, `${at}.shots`, list(text)),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.story, 'story', number),
    maybe(doc.scene, 'scene', text),
    needed(doc.shots, 'shots', list(shot)),
    needed(doc.interactions, 'interactions', list(interaction)),
    needed(doc.effects, 'effects', list(effect)),
  ),
);
