/* What is wrong in an .adp beside what keeps it from being read (src/core/disk/settings.ts): what the schema of the
   settings of its kind does not allow (the settings-schema.json of its tool, src/tools/<set>/<tool>/), each in words
   with where in the file. The service checks an .adp with it whenever the .adp is read, as the tests check the
   example's, and lists what it finds as warnings of the element in the Problems, with Open as Text: an .adp that
   reads is used as it reads, whatever its schema says of it. The schemas are compiled the first time a kind's is
   asked for, and again where the sets of tools are others (a project with versions of tools of its own). */
import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import { allTools, once } from '../../../tools/set';

/* the type of a kind without its version, as adp/knowledge-timeline */
const toolOf = (kind: string): string => kind.replace(/@.*$/, '');

/* the check of each kind's settings, by its tool, made of every schema the sets of tools hold */
const compiled = once(() => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const byTool = new Map<string, string>();
  for (const schema of allTools().flatMap(set => set.settingsSchemas ?? [])) {
    const { $id, properties } = schema as { $id?: string; properties?: { kind?: { const?: unknown } } };
    if (!$id || ajv.getSchema($id)) continue;
    ajv.addSchema(schema);
    const kind = properties?.kind?.const;
    if (typeof kind === 'string') byTool.set(toolOf(kind), $id);
  }
  const checks = new Map<string, ValidateFunction | undefined>();
  return (kind: string): ValidateFunction | undefined => {
    const tool = toolOf(kind);
    if (!checks.has(tool)) {
      const id = byTool.get(tool);
      checks.set(tool, id ? ajv.getSchema(id) : undefined);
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
          : error.keyword === 'const'
            ? `is not ${JSON.stringify(params.allowedValue)}`
            : (error.message ?? 'is not what the schema allows');
  return `${where || 'it'} ${what}`;
}
/* the errors of a schema that say the same as one deeper in it: a branch of anyOf or oneOf that did not match */
const BRANCHES = new Set(['anyOf', 'oneOf', 'if', 'allOf']);
/* an id the program reads is its own business: the reader takes any id an element carries (two that carry the same
   one are an error of their own), so the shape a schema gives ids is not told */
const isIdShape = (error: ErrorObject): boolean => error.keyword === 'pattern' && /(^|\/)id$/.test(error.instancePath);

/* the most a check says of one .adp */
const MOST = 20;
/** What the schema of the settings of a kind does not allow in an .adp of that kind, each in words; nothing where it
    allows all of it, or where the kind has no schema. */
export function settingsFindings(kind: string, plain: Readonly<Record<string, unknown>>): string[] {
  const check = compiled()(kind);
  if (!check || check(plain)) return [];
  const found = [
    ...new Set((check.errors ?? []).filter(error => !BRANCHES.has(error.keyword) && !isIdShape(error)).map(said)),
  ];
  return found.length > MOST ? [...found.slice(0, MOST), `and ${found.length - MOST} more`] : found;
}
