/* What is wrong in a Wardley map's .owm: components with a name, how visible and how evolved they are (0 to 1) and
   where they are evolving to, and what needs what by the places of both in the list of components. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  checked,
  flag,
  listOf,
  objectOf,
  outOfRange,
  share,
  text,
  twice,
  wholeFrom,
} from '../../../../../../core/platform/service/checking';

const component = objectOf(
  { id: text, name: text, visibility: share, evolution: share, user: flag, evolving: share, link: text },
  ['name', 'visibility', 'evolution'],
);
const need = listOf(wholeFrom(0, Number.MAX_SAFE_INTEGER));

export const checks: DocumentChecks = ({ document }) =>
  checked(
    document,
    objectOf({ components: listOf(component), needs: listOf(need) }, ['components', 'needs']),
    (doc, found) => {
      const count = Array.isArray(doc.components) ? doc.components.length : 0;
      outOfRange(doc.needs, 'needs', 0, count, found, 'component');
      outOfRange(doc.needs, 'needs', 1, count, found, 'component');
      (Array.isArray(doc.needs) ? doc.needs : []).forEach((one: unknown, at) => {
        if (Array.isArray(one) && one.length !== 2) {
          found.push(`needs[${at}] is not two components: the one that needs, and the one it needs`);
        }
      });
      twice(doc.components, 'components', 'name', found);
    },
  );
