/* What keeps the causal loop diagram's tool from reading a document: its variables, the links between them and the
   loops they make, each with what the tool draws it by. A link names its variables by their place in the list; a variable and a loop may keep an id. A variable may say what is better for it and the value an originating variable starts with; the diagram may hold scenarios of overwrites of those values. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  share,
  text,
} from '../../../client/reading';

const variable = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    maybe(members.link, `${at}.link`, text),
    maybe(members.inspect, `${at}.inspect`, oneOf('neutral', 'full', 'empty', 'middle')),
    maybe(members.pressure, `${at}.pressure`, share),
  ),
);
const loop = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.type, `${at}.type`, oneOf('R', 'B')),
    needed(members.x, `${at}.x`, number),
    needed(members.y, `${at}.y`, number),
    maybe(members.members, `${at}.members`, list(text)),
  ),
);
const scenario = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(
      members.values,
      `${at}.values`,
      list(
        object((one, at2) =>
          first(
            needed(one.variable, `${at2}.variable`, text),
            maybe(one.pressure, `${at2}.pressure`, share),
            maybe(one.impact, `${at2}.impact`, number),
          ),
        ),
      ),
    ),
  ),
);

export const reads = document(doc => {
  const fault = first(
    needed(doc.variables, 'variables', list(variable)),
    needed(
      doc.links,
      'links',
      list(
        object((members, at) =>
          first(
            needed(members.from, `${at}.from`, number),
            needed(members.to, `${at}.to`, number),
            needed(members.sign, `${at}.sign`, oneOf('+', '-')),
            maybe(members.delay, `${at}.delay`, flag),
            maybe(members.flipped, `${at}.flipped`, flag),
          ),
        ),
      ),
    ),
    needed(doc.loops, 'loops', list(loop)),
    maybe(doc.scenarios, 'scenarios', list(scenario)),
    maybe(doc.scenario, 'scenario', text),
  );
  if (fault) return fault;
  /* a link to a variable that is not there could not be drawn */
  const count = (doc.variables as unknown[]).length;
  const links = doc.links as { from: number; to: number }[];
  const there = (place: number): boolean => Number.isInteger(place) && place >= 0 && place < count;
  const wrong = links.findIndex(link => !there(link.from) || !there(link.to));
  return wrong < 0 ? undefined : `links[${wrong}] names a variable that is not there`;
});
