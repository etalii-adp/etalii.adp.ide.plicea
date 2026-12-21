/* What is wrong in a data schema's .schema.json: its fields, each a name, a type, whether it is required, a constraint
   and what it maps to, and its settings: format, version and compatibility. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { checked, flag, listOf, objectOf, text } from '../../../../../../core/platform/service/checking';

const field = (value: unknown, path: string, found: string[]): void => {
  if (!Array.isArray(value) || value.length !== 5) {
    return void found.push(
      `${path} is not a field: a name, a type, whether it is required, a constraint and what it maps to`,
    );
  }
  text(value[0], `${path}[0]`, found);
  text(value[1], `${path}[1]`, found);
  flag(value[2], `${path}[2]`, found);
  text(value[3], `${path}[3]`, found);
  text(value[4], `${path}[4]`, found);
};

export const checks: DocumentChecks = ({ document }) =>
  checked(
    document,
    objectOf(
      {
        fields: listOf(field),
        settings: objectOf({ format: text, version: text, compat: text }, ['format', 'version', 'compat']),
      },
      ['fields', 'settings'],
    ),
    (doc, found) => {
      const names = (Array.isArray(doc.fields) ? doc.fields : []).flatMap((one: unknown) =>
        Array.isArray(one) && typeof one[0] === 'string' ? [one[0]] : [],
      );
      for (const name of new Set(names.filter((one, at) => names.indexOf(one) !== at))) {
        found.push(`fields has more than one field called "${name}"`);
      }
    },
  );
