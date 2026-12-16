/* What is wrong in a knowledge base's .kb.yaml: its properties, each a name and a type, and its entries, each a cell
   for every property. */
import type { DocumentChecks } from '../../../../../core/platform/service/statement';
import { checked, isObject, listOf, objectOf, oneOf, text, twice } from '../../../../../core/platform/service/checking';

const property = objectOf({ name: text, type: oneOf('title', 'text', 'select', 'date', 'person', 'number') }, [
  'name',
  'type',
]);
const entry = objectOf({ cells: listOf(text), link: text }, ['cells']);

export const checks: DocumentChecks = ({ document }) =>
  checked(
    document,
    objectOf({ properties: listOf(property), entries: listOf(entry) }, ['properties', 'entries']),
    (doc, found) => {
      twice(doc.properties, 'properties', 'name', found, 'name');
      const count = Array.isArray(doc.properties) ? doc.properties.length : 0;
      (Array.isArray(doc.entries) ? doc.entries : []).forEach((one: unknown, at) => {
        if (isObject(one) && Array.isArray(one.cells) && one.cells.length > count)
          found.push(`entries[${at}] has ${one.cells.length} cells, and there are ${count} properties`);
      });
    },
  );
