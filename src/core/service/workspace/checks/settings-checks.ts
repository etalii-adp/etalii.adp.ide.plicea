/* What is wrong in an .adp beside what keeps it from being read (src/core/disk/settings.ts): what the schema of the
   settings of its kind does not allow (the settings-schema.json of its tool, src/tools/<set>/<tool>/), each in words
   with where in the file. The service checks an .adp with it whenever the .adp is read, as the tests check the
   example's, and lists what it finds as warnings of the element in the Problems, with Open as Text: an .adp that
   reads is used as it reads, whatever its schema says of it. The schemas are compiled the first time a kind's is
   asked for, and again where the sets of tools are others (a project with versions of tools of its own). */
import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import { allTools, once } from '../../../loader/set';
import { ignored } from '../../../log';

/* the type of a kind without its version, as adp/knowledge-timeline */
const toolOf = (kind: string): string => kind.replace(/@.*/, '');

/* The shape a schema gives an id: the reader takes any id an element carries (two that carry the same one are an
   error of their own), so a schema is compiled without it, and an id of another shape is no finding. */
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
/* A schema is compiled into a function from its text, which a page's content security policy forbids (no
   'unsafe-eval'): where the service runs in a page or its worker, as the online version's and a guest's do, the
   settings are not checked against their schemas, and the files of the tools still are (checks/checks.ts). The
   program and the desktop app run it in Node, where they are. */
const inNode = (): boolean => {
  const scope = globalThis as {
    process?: { versions?: { node?: string } };
    document?: unknown;
    importScripts?: unknown;
  };
  return !!scope.process?.versions?.node && scope.document === undefined && scope.importScripts === undefined;
};

const compiled = once((): ((kind: string) => ValidateFunction | undefined) => {
  if (!inNode()) {
    return () => undefined;
  }
  const ajv = new Ajv2020({ allErrors: true, strict: false, logger: false });
  const byTool = new Map<string, string>();
  for (const schema of allTools().flatMap(set => set.settingsSchemas ?? [])) {
    const { $id, properties } = schema as { $id?: string; properties?: { kind?: { const?: unknown } } };
    if (!$id || ajv.getSchema($id)) {
      continue;
    }
    ajv.addSchema(withoutIdShape(schema) as object);
    const kind = properties?.kind?.const;
    if (typeof kind === 'string') {
      byTool.set(toolOf(kind), $id);
    }
  }
  const checks = new Map<string, ValidateFunction | undefined>();
  return (kind: string): ValidateFunction | undefined => {
    const tool = toolOf(kind);
    if (!checks.has(tool)) {
      const id = byTool.get(tool);
      let check: ValidateFunction | undefined;
      try {
        check = id ? ajv.getSchema(id) : undefined;
      } catch (error) {
        /* a schema that cannot be compiled here checks nothing */ ignored('workspace/settings-checks')(error);
      }
      checks.set(tool, check);
    }
    return checks.get(tool);
  };
});

/* where in the file, as a person reads it: children[2].kind */
const placeOf = (pointer: string): string =>
  pointer
    .split('/')
    .slice(1)
    .map(part => part.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((path, part) => (/^\d+$/.test(part) ? `${path}[${part}]` : path ? `${path}.${part}` : part), '');
function said(error: ErrorObject): string {
  const where = placeOf(error.instancePath);
  const params = error.params as Record<string, unknown>;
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
              : (error.message ?? 'is not what the schema allows');
  return `${where || 'it'} ${what}`;
}
/* the errors of a schema that say the same as one deeper in it: a branch of anyOf or oneOf that did not match */
/* What a value that fits none of the forms a schema allows it says: that, once, where it is (its anyOf or oneOf), and
   not what each form it does not fit would want of it, which says many things and most of them wrongly; so what is
   found at or under the place of such a value is left out for it. An if or an allOf says only that what is under it
   failed, which is told by itself. */
function told(errors: readonly ErrorObject[]): ErrorObject[] {
  const forms = errors
    .filter(error => error.keyword === 'anyOf' || error.keyword === 'oneOf')
    .map(error => error.instancePath);
  const under = (error: ErrorObject): boolean =>
    forms.some(place => error.instancePath === place || error.instancePath.startsWith(place + '/'));
  return errors.filter(error =>
    error.keyword === 'anyOf' || error.keyword === 'oneOf'
      ? !forms.some(place => place !== error.instancePath && error.instancePath.startsWith(place + '/'))
      : error.keyword !== 'if' && error.keyword !== 'allOf' && !under(error),
  );
}

/* the most a check says of one .adp */
const MOST = 20;
/** What the schema of the settings of a kind does not allow in an .adp of that kind, each in words; nothing where it
    allows all of it, or where the kind has no schema. */
export function settingsFindings(kind: string, plain: Readonly<Record<string, unknown>>): string[] {
  const check = compiled()(kind);
  if (!check || check(plain)) {
    return [];
  }
  const found = [...new Set(told(check.errors ?? []).map(said))];
  return found.length > MOST ? [...found.slice(0, MOST), `and ${found.length - MOST} more`] : found;
}
