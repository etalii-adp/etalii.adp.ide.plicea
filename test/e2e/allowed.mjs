/* The differences between two traces that are meant (test/golden/allowed.json). An entry names the fields of a step
   it is about, as a pattern the name of a field matches as a whole, and says why the difference is one that is meant.
   It says what is meant in one of these ways:

   - both: a pattern both sides match from their start. The whole field may then differ.
   - from and to: a pattern of what the field was in the first trace, and one of what it is in the second. The whole
     field may then differ, that way around only: what shows now where nothing did is not what went out of sight.
   - either: a pattern of the texts that stand in each other's place. Every match of it, in either side, counts as the
     same text. Several entries can take part in one field, in the order they are listed, and a field that is the same
     with them is meant.
   - near: a pattern of a number that may differ a little, the number being its first group, with by, how much at most.
     Where both sides have as many matches of it and every number is within that of the one in its place, the matches
     count as the same text; where one number is further off, none does.

   An entry that names steps (step), as a pattern the label of a step matches as a whole, is about those steps only:
   what is meant at one moment of the walk is then no licence for the same field at every other one.

   An entry that says on which system the first trace was recorded counts on every other system and not on that one
   (forSystem): what follows from a system's fonts is no difference between two walks on one system.

   A step only the second trace has is meant where an entry names its label as added, as a pattern the label matches as
   a whole; a step only the first trace has is never meant.

   An item only the second trace has is named by an entry as item: a pattern found in a field of the second trace, whose
   first group is the id of that item there. The ids of a trace are numbered in the order they show, and the hashes of
   its commits with them (walk.mjs, normalise), so an item the examples gained would be a difference in every id and
   hash after it. The second trace is compared as if the item had an id of another row of numbers (ID+0, ID+1, in the
   order of the entries) and every id and hash after it the number it had without it. What shows of the item is a
   difference as any other, which an entry about its field explains.

   A difference no entry explains makes the comparison fail. */
import { differences } from './walk.mjs';

const MARK = '§';
const matches = (pattern, text) => new RegExp('^(?:' + pattern + ')$').test(text);
const about = (rule, found) =>
  !!rule.field && matches(rule.field, found.field) && (rule.step === undefined || matches(rule.step, found.label));
/* both sides without what an entry says stands in each other's place */
const without = (rule, sides) => {
  if (rule.either) {
    return sides.map(side => side.replace(new RegExp(rule.either, 'g'), MARK));
  }
  const numbers = sides.map(side => [...side.matchAll(new RegExp(rule.near, 'g'))].map(match => Number(match[1])));
  const close =
    numbers[0].length === numbers[1].length &&
    numbers[0].every((value, at) => Math.abs(value - numbers[1][at]) <= rule.by);
  return close ? sides.map(side => side.replace(new RegExp(rule.near, 'g'), MARK)) : sides;
};

/* every text a trace holds, each given through change, in the order the steps and their fields have */
const texts = (value, change) =>
  typeof value === 'string'
    ? change(value)
    : Array.isArray(value)
      ? value.map(one => texts(one, change))
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, texts(one, change)]))
        : value;
const NUMBERED = /(?<![0-9A-Za-z])(ID|HASH)(\d+)(?!\d)/g;
/* The second trace with the items the entries name as new taken out of the numbering of its ids and hashes. */
function withoutNew(rules, trace) {
  let now = trace;
  rules
    .filter(rule => rule.item)
    .forEach((rule, order) => {
      const said = [];
      texts(now, text => {
        said.push(text);
        return text;
      });
      const id = said.map(text => new RegExp(rule.item).exec(text)?.[1]).find(Boolean);
      if (id === undefined) {
        return;
      }
      const at = Number(id.slice(2));
      now = texts(now, text =>
        text.replace(NUMBERED, (whole, kind, number) =>
          whole === id ? `ID+${order}` : Number(number) > at ? kind + (Number(number) - 1) : whole,
        ),
      );
    });
  return now;
}

/* The entries that count on a system, which is what process.platform says of it. */
export const forSystem = (rules, system) => rules.filter(rule => rule.recorded !== system);

/* Every field two traces differ in, as differences() gives them, each with the entries that explain it (meant) and
   both sides as those entries leave them (left). A difference no entry explains has no entries. */
export function explained(rules, a, b) {
  return differences(a, withoutNew(rules, b)).map(found => {
    if (!found.field) {
      const added = rules.find(
        rule => rule.added && found.side === 'b' && new RegExp('^(?:' + rule.added + ')$').test(found.label),
      );
      return { ...found, meant: added ? [added] : [] };
    }
    const whole = rules.find(
      rule =>
        about(rule, found) &&
        (rule.both
          ? [found.a, found.b].every(side => new RegExp(rule.both).test(side))
          : rule.from !== undefined && new RegExp(rule.from).test(found.a) && new RegExp(rule.to).test(found.b)),
    );
    if (whole) {
      return { ...found, meant: [whole] };
    }
    const took = [];
    let [s, t] = [found.a, found.b];
    for (const rule of rules) {
      if ((!rule.either && !rule.near) || !about(rule, found)) {
        continue;
      }
      const [u, v] = without(rule, [s, t]);
      if (u !== s || v !== t) {
        took.push(rule);
      }
      [s, t] = [u, v];
    }
    return { ...found, meant: s === t ? took : [], left: { ...found, a: s, b: t } };
  });
}
