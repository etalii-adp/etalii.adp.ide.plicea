/* What is wrong in a technology radar's .radar.yaml: its trends, each with a name, how far along the curve it is (0 to
   100) and how long it has to go to the plateau. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import {
  checked,
  listOf,
  objectOf,
  oneOf,
  text,
  twice,
  type Check,
} from '../../../../../../core/platform/service/checking';

const along: Check = (value, path, found) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    found.push(`${path} is not a number from 0 to 100`);
  }
};
const trend = objectOf(
  {
    id: text,
    name: text,
    at: along,
    plateau: oneOf('under 2 years', '2 to 5 years', '5 to 10 years', 'over 10 years', 'obsolete before'),
    note: text,
    link: text,
  },
  ['name', 'at', 'plateau'],
);

export const checks: DocumentChecks = ({ document }) =>
  checked(document, objectOf({ trends: listOf(trend) }, ['trends']), (doc, found) =>
    twice(doc.trends, 'trends', 'name', found, 'name'),
  );
