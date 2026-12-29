/* Whether the parameters of a function are what every model's API takes: a JSON Schema of draft 2020-12, as Anthropic
   holds a function's input_schema to and refuses the whole request over one that is not, with names of parameters an
   API takes. A function of a tool's document is offered with "item", the id of the document, beside its own parameters
   (tools.ts), so a tool's function may not name a parameter "item" itself: it would stand twice in "required", and the
   id of the document would be taken for its own value. A function whose parameters are wrong is left out of what the
   agent is offered, and Problems says which and why (stores/status.ts), so that one wrong function does not stop the
   agent. */
import { functionsOf } from '../../../platform/kind';
import type { AgentParameters } from '../../../platform/service/agent';
import { agentForms } from '../../../loader/service/agents';
import { userTools } from '../../../loader/set';

/* the parameter every function of a tool's document is given, the id of that document (tools.ts) */
export const DOCUMENT_PARAMETER = 'item';

/* the names of parameters the models' APIs take (Anthropic's rule for a property, which the others take too) */
const NAME = /^[A-Za-z0-9_.-]{1,64}$/;
const TYPES = new Set(['string', 'number', 'integer', 'boolean', 'array', 'object']);
const BOUNDS = ['minLength', 'maxLength', 'minItems', 'maxItems'] as const;

/* What is wrong with one schema, at every depth, held to JSON Schema 2020-12 as far as AgentSchema reaches. It is
   written out rather than compiled from the meta-schema, as a validator such as Ajv compiles code, which the page of
   the online version and a guest's page may not run (their Content Security Policy refuses eval); the unit test holds
   it to the meta-schema itself (test/unit/agent-schemas.test.ts). */
function faultsOf(schema: unknown, at: string, faults: string[]): void {
  if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) {
    faults.push(`${at} is no schema`);
    return;
  }
  const one = schema as Record<string, unknown>;
  if (!TYPES.has(one.type as string)) {
    faults.push(`${at} has no type JSON Schema knows (${String(one.type)})`);
  }
  if (one.description !== undefined && typeof one.description !== 'string') {
    faults.push(`${at}.description is no text`);
  }
  for (const key of BOUNDS) {
    if (one[key] !== undefined && !(Number.isInteger(one[key]) && (one[key] as number) >= 0)) {
      faults.push(`${at}.${key} is no whole number of 0 or more`);
    }
  }
  for (const key of ['minimum', 'maximum'] as const) {
    if (one[key] !== undefined && !(typeof one[key] === 'number' && Number.isFinite(one[key]))) {
      faults.push(`${at}.${key} is no number`);
    }
  }
  if (one.enum !== undefined && !Array.isArray(one.enum)) {
    faults.push(`${at}.enum is no list`);
  }
  if (one.items !== undefined) {
    faultsOf(one.items, `${at}[]`, faults);
  }
  if (one.properties !== undefined) {
    if (typeof one.properties !== 'object' || one.properties === null || Array.isArray(one.properties)) {
      faults.push(`${at}.properties is no object`);
    } else {
      for (const [name, member] of Object.entries(one.properties)) {
        const path = at ? `${at}.${name}` : name;
        if (!NAME.test(name)) {
          faults.push(`${path} is no name of a parameter an API takes`);
        }
        faultsOf(member, path, faults);
      }
    }
  }
  if (one.required !== undefined) {
    if (!Array.isArray(one.required) || one.required.some(name => typeof name !== 'string')) {
      faults.push(`${at || 'the parameters'}: required is no list of names`);
    } else if (new Set(one.required).size !== one.required.length) {
      faults.push(`${at || 'the parameters'}: required names a parameter twice`);
    }
  }
}

/** What is wrong with the parameters of a function as a model's API reads them, in words; none where nothing is. The
    parameters are read as they are sent, as JSON, so that a value JSON does not keep (as Infinity) is seen as sent. */
export function schemaFaults(parameters: AgentParameters): string[] {
  const sent: unknown = JSON.parse(JSON.stringify(parameters));
  const faults: string[] = [];
  faultsOf(sent, '', faults);
  if ((sent as { type?: unknown }).type !== 'object') {
    faults.push('the parameters are no object');
  }
  return faults;
}

/** What is wrong with a function of a tool's document, as it is offered with "item" beside its own parameters. */
export function documentFunctionFaults(parameters: AgentParameters): string[] {
  if (Object.hasOwn(parameters.properties, DOCUMENT_PARAMETER) || parameters.required?.includes(DOCUMENT_PARAMETER)) {
    return [
      `it names a parameter "${DOCUMENT_PARAMETER}", which every function of a document is given as the id of the document`,
    ];
  }
  return schemaFaults(parameters);
}

const faultsOfSet = new WeakMap<object, ReadonlyArray<{ readonly name: string; readonly faults: readonly string[] }>>();

/** Every function a tool offers the agent whose parameters a model's API would refuse, by the name it is offered under,
    with what is wrong with it: a tool's functions of its documents, and those of the tools without a kind. */
export function agentFunctionFaults(): ReadonlyArray<{ readonly name: string; readonly faults: readonly string[] }> {
  /* found once for a set of tools, which changes only when tools are added: Status asks for it at every read */
  const set = userTools();
  const known = faultsOfSet.get(set);
  if (known) {
    return known;
  }
  const found: Array<{ name: string; faults: string[] }> = [];
  for (const [, form] of agentForms()) {
    for (const one of form.functions) {
      const faults = documentFunctionFaults(one.parameters);
      if (faults.length) {
        found.push({ name: `${form.name}_${one.name}`, faults });
      }
    }
  }
  for (const one of set.functions ?? []) {
    for (const fn of one.functions) {
      const faults = schemaFaults(fn.parameters);
      if (faults.length) {
        found.push({ name: `${functionsOf(one.named)}_${fn.name}`, faults });
      }
    }
  }
  faultsOfSet.set(set, found);
  return found;
}

/** What Problems says of a function the agent is not offered. */
export const faultSaid = (name: string, faults: readonly string[]): string =>
  `The agent is not offered ${name}, as its parameters are wrong: ${faults.join('; ')}.`;
