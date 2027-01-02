/* What is wrong in an .adp beside what keeps it from being read (src/core/disk/settings.ts): what the schema of the
   settings of its kind does not allow (the settings-schema.json of its tool, src/tools/<set>/<tool>/), each in words
   with where in the file. The service checks an .adp with it whenever the .adp is read, as the tests check the
   example's, and lists what it finds as warnings of the element in the Problems, with Open as Text: an .adp that
   reads is used as it reads, whatever its schema says of it. The schemas are read as they are (json-schema.ts), so that
   an .adp is checked wherever the service runs, and gathered again where the sets of tools are others (a project with
   versions of tools of its own). */
import { allTools, once } from '../../../loader/set';
import { ignored } from '../../../log';
import { Schemas } from './json-schema';
import type { SchemaError } from './json-schema-keywords';

/* the type of a kind without its version, as adp/knowledge-timeline */
const toolOf = (kind: string): string => kind.replace(/@.*/, '');

/* The shape a schema gives an id: the reader takes any id an element carries (two that carry the same one are an
   error of their own), so a schema is read without it, and an id of another shape is no finding. */
const ID_SHAPE = '^[0-9a-z]{25}$';
function withoutIdShape(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(withoutIdShape);
  }
  if (!schema || typeof schema !== 'object') {
    return schema;
  }
  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key, value]) => !(key === 'pattern' && value === ID_SHAPE))
      .map(([key, value]) => [key, withoutIdShape(value)]),
  );
}

/* the check of each kind's settings, by its tool, made of every schema the sets of tools hold */
const gathered = once((): ((kind: string, plain: unknown) => readonly SchemaError[]) => {
  const schemas = new Schemas();
  const byTool = new Map<string, string>();
  for (const schema of allTools().flatMap(set => set.settingsSchemas ?? [])) {
    const { $id, properties } = schema as { $id?: string; properties?: { kind?: { const?: unknown } } };
    if (!$id || schemas.has($id)) {
      continue;
    }
    schemas.add($id, withoutIdShape(schema) as object);
    const kind = properties?.kind?.const;
    if (typeof kind === 'string') {
      byTool.set(toolOf(kind), $id);
    }
  }
  return (kind, plain) => {
    const id = byTool.get(toolOf(kind));
    try {
      return id ? schemas.errors(id, plain) : [];
    } catch (error) {
      /* a schema that cannot be read checks nothing */ ignored('workspace/settings-checks')(error);
      return [];
    }
  };
});

/* where in the file, as a person reads it: children[2].kind */
const placeOf = (pointer: string): string =>
  pointer
    .split('/')
    .slice(1)
    .map(part => part.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((path, part) => (/^\d+$/.test(part) ? `${path}[${part}]` : path ? `${path}.${part}` : part), '');
function said(error: SchemaError): string {
  const where = placeOf(error.at);
  const { params } = error;
  const what =
    error.keyword === 'unevaluatedProperties' || error.keyword === 'additionalProperties'
      ? `has ${String(params.unevaluatedProperty ?? params.additionalProperty)}, which ${where ? 'it' : 'an .adp of its kind'} does not keep`
      : error.keyword === 'required'
        ? `lacks ${String(params.missingProperty)}`
        : error.keyword === 'enum'
          ? `is none of ${(params.allowedValues as unknown[]).map(one => JSON.stringify(one)).join(', ')}`
          : error.keyword === 'anyOf' || error.keyword === 'oneOf'
            ? 'fits none of the forms its kind allows there'
            : error.keyword === 'const'
              ? `is not ${JSON.stringify(params.allowedValue)}`
              : error.message;
  return `${where || 'it'} ${what}`;
}
/* the keywords that say a value fits none of the forms a schema allows it */
const FORMS: ReadonlySet<string> = new Set(['anyOf', 'oneOf']);
/* the errors of a schema that say the same as one deeper in it: a branch of anyOf or oneOf that did not match */
/* What a value that fits none of the forms a schema allows it says: that, once, where it is (its anyOf or oneOf), and
   not what each form it does not fit would want of it, which says many things and most of them wrongly; so what is
   found at or under the place of such a value is left out for it. An if or an allOf says only that what is under it
   failed, which is told by itself. */
function told(errors: readonly SchemaError[]): SchemaError[] {
  const forms = new Set(errors.filter(({ keyword }) => FORMS.has(keyword)).map(({ at }) => at));
  /* whether such a value is above a place */
  const above = (at: string): boolean => {
    for (let end = at.lastIndexOf('/'); end >= 0; end = at.lastIndexOf('/', end - 1)) {
      if (forms.has(at.slice(0, end))) {
        return true;
      }
      if (!end) {
        break;
      }
    }
    return false;
  };
  return errors.filter(({ keyword, at }) =>
    FORMS.has(keyword) ? !above(at) : keyword !== 'if' && keyword !== 'allOf' && !forms.has(at) && !above(at),
  );
}

/* the most a check says of one .adp */
const MOST = 20;
/** What the schema of the settings of a kind does not allow in an .adp of that kind, each in words; nothing where it
    allows all of it, or where the kind has no schema. */
export function settingsFindings(kind: string, plain: Readonly<Record<string, unknown>>): string[] {
  const found = [...new Set(told(gathered()(kind, plain)).map(said))];
  return found.length > MOST ? [...found.slice(0, MOST), `and ${found.length - MOST} more`] : found;
}
