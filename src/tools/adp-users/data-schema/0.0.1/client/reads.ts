/* What keeps the tool from reading a data schema: no fields or settings, or a field that is none. A .schema.json that is
   a JSON Schema of its own is none of this tool either. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  not,
  object,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';

const field = (value: unknown, path: string): Fault | undefined =>
  Array.isArray(value) && value.length === 5
    ? first(
        ...[text, text, flag, text, text].map((read, at) => read((value as readonly unknown[])[at], `${path}[${at}]`)),
      )
    : not(path, 'a field: a name, a type, whether it is required, a constraint and what it maps to');
const settings = object((members, at) =>
  first(...['format', 'version', 'compat'].map(name => needed(members[name], `${at}.${name}`, text))),
);

export const reads = document(doc =>
  first(
    needed(doc.fields, 'fields', list(field)),
    needed(doc.settings, 'settings', settings),
    maybe(doc.usedBy, 'usedBy', list(text)),
  ),
);
