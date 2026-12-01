/* The differences between two traces that are meant (test/golden/allowed.json). An entry names the fields of a step
   it is about, as a pattern the name of a field matches as a whole, and says why the difference is one that is meant.
   It says what is meant in one of two ways:

   - both: a pattern both sides match from their start. The whole field may then differ.
   - either: a pattern of the texts that stand in each other's place. Every match of it, in either side, counts as the
     same text. Several entries can take part in one field, in the order they are listed, and a field that is the same
     with them is meant.

   A step only the second trace has is meant where an entry names its label as added, as a pattern the label matches as
   a whole; a step only the first trace has is never meant.

   A difference no entry explains makes the comparison fail. */
import { differences } from './walk.mjs';

const MARK = '§';
const about = (rule, field) => !!rule.field && new RegExp('^(?:' + rule.field + ')$').test(field);

/* Every field two traces differ in, as differences() gives them, each with the entries that explain it (meant) and
   both sides as those entries leave them (left). A difference no entry explains has no entries. */
export function explained(rules, a, b) {
  return differences(a, b).map(found => {
    if (!found.field) {
      const added = rules.find(
        rule => rule.added && found.side === 'b' && new RegExp('^(?:' + rule.added + ')$').test(found.label),
      );
      return { ...found, meant: added ? [added] : [] };
    }
    const whole = rules.find(
      rule =>
        rule.both && about(rule, found.field) && [found.a, found.b].every(side => new RegExp(rule.both).test(side)),
    );
    if (whole) return { ...found, meant: [whole] };
    const took = [];
    let [s, t] = [found.a, found.b];
    for (const rule of rules) {
      if (!rule.either || !about(rule, found.field)) continue;
      const pattern = new RegExp(rule.either, 'g');
      const [u, v] = [s.replace(pattern, MARK), t.replace(pattern, MARK)];
      if (u !== s || v !== t) took.push(rule);
      [s, t] = [u, v];
    }
    return { ...found, meant: s === t ? took : [], left: { ...found, a: s, b: t } };
  });
}
