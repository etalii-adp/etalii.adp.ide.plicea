/* What the schema refused, said as a person reads it (etalii.adp spec 123, FR-019): which cell, which output, which
   field, and what is expected there. The schema's own words stay in the finding's details. */
import type { SchemaError } from './schema';
import { present } from '../../../../../core/platform/present';

/** The part of the notebook a JSON pointer names, in words: "cell 4, output 1, field "output_type"". */
export function placeInWords(path: string): string {
  const steps = path.split('/').slice(1);
  const words: string[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = present(steps[i], 'steps[i]').replace(/~1/g, '/').replace(/~0/g, '~');
    const next = steps[i + 1];
    if ((step === 'cells' || step === 'outputs') && next !== undefined && /^\d+$/.test(next)) {
      words.push(`${step === 'cells' ? 'cell' : 'output'} ${Number(next) + 1}`);
      i++;
    } else if (/^\d+$/.test(step)) {
      words.push(`item ${Number(step) + 1}`);
    } else {
      words.push(`"${step}"`);
    }
  }
  return words.length ? words.join(', ') : 'the notebook';
}

const typeWords: Readonly<Record<string, string>> = {
  string: 'a text',
  integer: 'a whole number',
  number: 'a number',
  boolean: 'true or false',
  object: 'an object',
  array: 'a list',
  null: 'null',
};

const valueAt = (value: unknown, pointer: string): unknown => {
  let at = value;
  for (const step of pointer.split('/').slice(1)) {
    at = (at as Record<string, unknown> | undefined)?.[step.replace(/~1/g, '/').replace(/~0/g, '~')];
  }
  return at;
};

/** A schema's error as a sentence. */
export function sentenceOf(error: SchemaError, notebook: unknown): string {
  const where = placeInWords(error.path);
  const Where = present(where[0], 'where[0]').toUpperCase() + where.slice(1);
  switch (error.keyword) {
    case 'required':
      return `${Where} needs the field "${error.member}".`;
    case 'additionalProperties':
      return `${Where} has the field "${error.member}", which nbformat does not allow there.`;
    case 'type': {
      const wanted = /must be (.+)$/.exec(error.message)?.[1] ?? '';
      return `${Where} must be ${wanted
        .split(' or ')
        .map(one => typeWords[one] ?? one)
        .join(' or ')}.`;
    }
    case 'enum':
      return `${Where} ${error.message}.`;
    case 'pattern':
      return error.path.endsWith('/id')
        ? `${Where} is no valid cell id: it holds only letters, digits, - and _, from 1 to 64 of them.`
        : `${Where} is not written as it must be (${error.message}).`;
    case 'minLength':
    case 'maxLength':
      return error.path.endsWith('/id')
        ? `${Where} is no valid cell id: it holds from 1 to 64 characters.`
        : `${Where} ${error.message}.`;
    case 'minimum':
    case 'maximum':
      return `${Where} ${error.message}.`;
    case 'uniqueItems':
      return `${Where} ${error.message}.`;
    case 'oneOf': {
      const at = valueAt(notebook, error.path) as Record<string, unknown> | undefined;
      if (/^\/cells\/\d+$/.test(error.path)) {
        return typeof at?.cell_type === 'string'
          ? `${Where} is of the type "${at.cell_type}", which nbformat does not know: a cell is code, markdown or raw.`
          : `${Where} does not say its type: it needs "cell_type" (code, markdown or raw).`;
      }
      if (/\/outputs\/\d+$/.test(error.path)) {
        return typeof at?.output_type === 'string'
          ? `${Where} is of the type "${at.output_type}", which nbformat does not know: an output is execute_result, display_data, stream or error.`
          : `${Where} does not say its type: it needs "output_type".`;
      }
      return `${Where} ${error.message}.`;
    }
    default:
      return `${Where} ${error.message}.`;
  }
}
