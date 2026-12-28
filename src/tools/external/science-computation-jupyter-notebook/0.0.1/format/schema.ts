/* A notebook checked against nbformat's JSON Schema (etalii.adp spec 123, FR-009, research R2). The schemas are
   draft-04 and use a small part of it; this reads them as they are, keyword by keyword, rather than compiling them
   into code, since the pages of Plicea run no code made at run time (their content security policy has no
   'unsafe-eval', which Ajv's compiled checks need). A keyword it does not know stops it at once, so that a newer schema
   that asks more is noticed rather than half checked. Nothing here reads a disk. */

export type Schema = boolean | Readonly<Record<string, unknown>>;

export interface SchemaError {
  /* where in the notebook, as a JSON pointer (/cells/3/outputs/0) */
  readonly path: string;
  /* the keyword that refused it, and the part of the schema it is in */
  readonly keyword: string;
  readonly schemaPath: string;
  readonly message: string;
  /* for required, the member that is missing; for additionalProperties, the one that is too many */
  readonly member?: string;
  /* for oneOf, what each of its branches refused */
  readonly branches?: ReadonlyArray<readonly SchemaError[]>;
  /* for oneOf, the schema each branch refers to, where it is a $ref */
  readonly refs?: ReadonlyArray<string | undefined>;
}

/* the keywords that say what a value must be, and those that only describe it */
export const CHECKING: ReadonlySet<string> = new Set([
  '$ref',
  'type',
  'enum',
  'required',
  'properties',
  'patternProperties',
  'additionalProperties',
  'items',
  'uniqueItems',
  'minLength',
  'maxLength',
  'pattern',
  'minimum',
  'maximum',
  'oneOf',
  'not',
]);
export const DESCRIBING: ReadonlySet<string> = new Set([
  '$schema',
  'id',
  'description',
  'definitions',
  'title',
  'default',
]);
/* every keyword draft 4 checks with: one of these that this checker does not read stops it, so that it never passes
   over what nbformat's would check. A word that is none of them is passed over, as every checker of draft 4 does; the
   schemas of nbformat have such slips (item for items under metadata.authors, source_hidden and outputs_hidden beside
   properties rather than in them), which check nothing in nbformat either. */
export const DRAFT_4: ReadonlySet<string> = new Set([
  '$ref',
  'multipleOf',
  'maximum',
  'exclusiveMaximum',
  'minimum',
  'exclusiveMinimum',
  'maxLength',
  'minLength',
  'pattern',
  'additionalItems',
  'items',
  'maxItems',
  'minItems',
  'uniqueItems',
  'maxProperties',
  'minProperties',
  'required',
  'additionalProperties',
  'properties',
  'patternProperties',
  'dependencies',
  'enum',
  'type',
  'allOf',
  'anyOf',
  'oneOf',
  'not',
]);

export const escape = (step: string): string => step.replace(/~/g, '~0').replace(/\//g, '~1');

const typeOf = (value: unknown): string =>
  value === null
    ? 'null'
    : Array.isArray(value)
      ? 'array'
      : typeof value === 'number'
        ? Number.isInteger(value)
          ? 'integer'
          : 'number'
        : typeof value;

export const fits = (value: unknown, type: string): boolean => {
  const actual = typeOf(value);
  return actual === type || (type === 'number' && actual === 'integer');
};
