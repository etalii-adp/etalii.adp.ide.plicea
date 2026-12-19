/* Whether the parameters of a function are what every model's API takes: a JSON Schema of draft 2020-12, as Anthropic
   holds a function's input_schema to and refuses the whole request over one that is not, with names of parameters an
   API takes. A function of a tool's document is offered with "item", the id of the document, beside its own parameters
   (tools.ts), so a tool's function may not name a parameter "item" itself: it would stand twice in "required", and the
   id of the document would be taken for its own value. A function whose parameters are wrong is left out of what the
   agent is offered, and Problems says which and why (stores/status.ts), so that one wrong function does not stop the
   agent. */
import Ajv2020 from 'ajv/dist/2020.js';
import type { AgentParameters, AgentSchema } from '../../../platform/service/agent';
import { agentForms } from '../../../loader/service/agents';
import { userTools } from '../../../loader/set';

/* the parameter every function of a tool's document is given, the id of that document (tools.ts) */
export const DOCUMENT_PARAMETER = 'item';

/* the names of parameters the models' APIs take (Anthropic's rule for a property, which the others take too) */
const NAME = /^[A-Za-z0-9_.-]{1,64}$/;

let ajv: Ajv2020 | undefined;
const metaSchema = (): Ajv2020 => (ajv ??= new Ajv2020({ strict: false, logger: false }));

/* the names of the members of an object, at every depth, with where each is */
function namesOf(properties: Readonly<Record<string, AgentSchema>> | undefined, path: string): [string, string][] {
  const found: [string, string][] = [];
  for (const [name, schema] of Object.entries(properties ?? {})) {
    found.push([name, `${path}${name}`]);
    found.push(...namesOf(schema.properties, `${path}${name}.`));
    if (schema.items) found.push(...namesOf(schema.items.properties, `${path}${name}[].`));
  }
  return found;
}

/** What is wrong with the parameters of a function as a model's API reads them, in words; none where nothing is. The
    parameters are read as they are sent, as JSON, so that a value JSON does not keep (as Infinity) is seen as sent. */
export function schemaFaults(parameters: AgentParameters): string[] {
  const sent: unknown = JSON.parse(JSON.stringify(parameters));
  const faults: string[] = [];
  if (!metaSchema().validateSchema(sent as object))
    faults.push(
      ...(metaSchema().errors ?? []).map(
        error => `${error.instancePath || '/'} ${error.message ?? 'is not JSON Schema 2020-12'}`,
      ),
    );
  for (const [name, at] of namesOf(parameters.properties, ''))
    if (!NAME.test(name)) faults.push(`${at} is no name of a parameter an API takes`);
  return faults;
}

/** What is wrong with a function of a tool's document, as it is offered with "item" beside its own parameters. */
export function documentFunctionFaults(parameters: AgentParameters): string[] {
  if (Object.hasOwn(parameters.properties, DOCUMENT_PARAMETER) || parameters.required?.includes(DOCUMENT_PARAMETER))
    return [
      `it names a parameter "${DOCUMENT_PARAMETER}", which every function of a document is given as the id of the document`,
    ];
  return schemaFaults(parameters);
}

/** Every function a tool offers the agent whose parameters a model's API would refuse, by the name it is offered under,
    with what is wrong with it: a tool's functions of its documents, and those of the tools without a kind. */
export function agentFunctionFaults(): { readonly name: string; readonly faults: readonly string[] }[] {
  const found: { name: string; faults: string[] }[] = [];
  for (const [, form] of agentForms())
    for (const one of form.functions) {
      const faults = documentFunctionFaults(one.parameters);
      if (faults.length) found.push({ name: `${form.name}_${one.name}`, faults });
    }
  for (const one of userTools().functions ?? [])
    for (const fn of one.functions) {
      const faults = schemaFaults(fn.parameters);
      if (faults.length) found.push({ name: `${one.named.name}_${fn.name}`, faults });
    }
  return found;
}

/** What Problems says of a function the agent is not offered. */
export const faultSaid = (name: string, faults: readonly string[]): string =>
  `The agent is not offered ${name}, as its parameters are wrong: ${faults.join('; ')}.`;
