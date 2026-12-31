/* What a network client offers the agent a person set, whatever its protocol: its requests in words, and the functions
   that add, change, move and take away requests, their checks and the variables, as a person does on the page. The
   parameters of a request are the fields of the protocol, each of its own type. That a request is sent is a call of
   the service (calls.ts). Nothing here reads a disk. */
import { leading, nth, perhaps } from '../../../../../../core/platform/present';
import type { AgentForm, AgentFunction, AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  namedIn,
  numberArg,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import type { TextForm } from '../../../../../../core/platform/disk';
import { emptyDocument, isNetDocument, type NetDocument, type NetRequest, type Rule } from '../../document';
import { addRequest, moveRequest, ruleOf, setField, setVariable } from '../../format/edits';
import { findingsOf } from '../../format/findings';
import { COMPARISONS, counts, parameterOf, valueOf, type Protocol } from '../../format/protocol';
import { ruleSaid } from '../../format/rules';

type Doc = NetDocument;
type Args = Readonly<Record<string, unknown>>;

const metaOf: Readonly<Record<string, AgentFunctionMeta>> = {
  add_request: {
    title: 'Add a request',
    effect: { does: 'adds' },
    when: 'Use it with everything the request sends and checks in one call.',
  },
  change_request: { title: 'Change a request', effect: { does: 'changes' } },
  move_request: { title: 'Move a request', effect: { does: 'changes' } },
  remove_request: { title: 'Remove a request', effect: { does: 'removes' } },
  set_variable: {
    title: 'Set a variable',
    effect: { does: 'changes' },
    when: 'Use it for what several requests share, as the address of a service, and with secret for a key or a password.',
  },
  remove_variable: { title: 'Remove a variable', effect: { does: 'removes' } },
};

const REQUEST = {
  type: 'string',
  description: 'A request: its id, or its name where no other request has that name.',
} as const;

const requestAt = (doc: Doc, args: Args): number =>
  namedIn(
    doc.requests,
    textArg(args, 'request'),
    'request',
    one => one.id,
    one => one.name,
  );

/* a value of a field in words, short enough to read */
function valueSaid(value: unknown): string {
  const text = typeof value === 'string' ? JSON.stringify(value) : (perhaps(JSON.stringify(value)) ?? '');
  return text.length > 2000 ? `${text.slice(0, 2000)} (and ${text.length - 2000} characters more)` : text;
}
/** The document in words. */
export function describe(protocol: Protocol, doc: Doc): string {
  const lines = [`Variables (${doc.variables?.length ?? 0}), named as {{name}} in a request:`];
  for (const one of doc.variables ?? []) {
    lines.push(
      `- ${one.name}: ${one.secret ? 'a secret, set by each person' : JSON.stringify(one.value ?? '')} (id ${one.id})`,
    );
  }
  lines.push('', `Requests (${doc.requests.length}), in the order of the list:`);
  if (!doc.requests.length) {
    lines.push('- none yet');
  }
  for (const request of doc.requests) {
    lines.push(`- "${request.name}" (id ${request.id})${request.description ? `: ${request.description}` : ''}`);
    for (const field of protocol.fields) {
      if (request[field.key] !== undefined && counts(protocol, field, request)) {
        lines.push(`  ${field.key}: ${valueSaid(valueOf(field, request))}`);
      }
    }
    lines.push(
      request.checks?.length
        ? `  valid where: ${request.checks.map(ruleSaid).join('; ')}`
        : `  valid where: ${protocol.usually} (it has no checks of its own)`,
    );
  }
  const findings = findingsOf(protocol, doc);
  if (findings.length) {
    lines.push('', 'What is wrong with it:', ...findings.map(one => `- ${one.message}`));
  }
  return lines.join('\n');
}

/** The agent statement of a network client: its service/agent. */
export function clientAgent(protocol: Protocol, form: TextForm<Doc>): AgentForm<Doc> {
  const details = {
    ...Object.fromEntries(protocol.fields.map(field => [field.key, parameterOf(field)])),
    description: { type: 'string', description: 'A few words of what the request is for; "" takes it away.' },
    checks: {
      type: 'array',
      maxItems: 100,
      description: `What makes an answer valid: every check has to hold. All of them: the list takes the place of the one there was, and an empty one leaves it to ${protocol.usually}.`,
      items: {
        type: 'object',
        properties: {
          of: { type: 'string', enum: protocol.measures, description: 'What of the answer is looked at.' },
          at: {
            type: 'string',
            description: 'Which one: the name of a header, or the path of a JSON value, as data[0].id.',
          },
          is: {
            type: 'string',
            enum: [...new Set(protocol.measures.flatMap(of => COMPARISONS[of]))],
            description: 'What it is held to. matches takes a regular expression, and fits a JSON schema.',
          },
          value: { type: 'string', description: 'What it is compared with; not for exists and missing.' },
        },
        required: ['of', 'is'],
      },
    },
  } as const;
  const fill = (request: NetRequest, args: Args): void => {
    for (const field of protocol.fields) {
      if (args[field.key] !== undefined) {
        setField(request, field, args[field.key]);
      }
    }
    if (args.description !== undefined) {
      const words = textArg(args, 'description', true);
      if (words) {
        request.description = words;
      } else {
        delete request.description;
      }
    }
    if (args.checks !== undefined) {
      const rules = (args.checks as Array<Omit<Rule, 'id'>>).map(one => ruleOf(protocol, one));
      if (rules.length) {
        request.checks = rules;
      } else {
        delete request.checks;
      }
    }
  };
  const wrong = (doc: Doc, request: NetRequest): string => {
    const found = findingsOf(protocol, { ...doc, requests: [request] });
    return found.length ? ` What is wrong with it: ${found.map(one => one.message).join(' ')}` : '';
  };
  const functions: ReadonlyArray<AgentFunction<Doc>> = [
    agentFunction<Doc>(
      'add_request',
      'Adds a request at the end of the list, with what it sends and what makes its answer valid. A text of it may name a variable as {{name}}.',
      { name: { type: 'string', description: 'What it is called in the list.' }, ...details },
      ['name', ...protocol.fields.flatMap(field => (field.needed ? [field.key] : []))],
      (before, args) => {
        const doc = copyOf(before);
        const name = textArg(args, 'name');
        const request = addRequest(doc, name);
        fill(request, args);
        return {
          document: doc,
          said: `Added "${name}" (id ${request.id}).${wrong(doc, request)}`,
          label: `Add ${name}`,
        };
      },
    ),
    agentFunction<Doc>(
      'change_request',
      'Changes what a request is called, sends or checks: what is given takes the place of what there was, and the rest stays. A text of "" takes a field away.',
      { request: REQUEST, name: { type: 'string', description: 'What it is called from now on.' }, ...details },
      ['request'],
      (before, args) => {
        const doc = copyOf(before);
        const request = nth(doc.requests, requestAt(doc, args));
        const name = textArg(args, 'name', true);
        if (name) {
          request.name = name;
        }
        fill(request, args);
        return {
          document: doc,
          said: `Changed "${request.name}".${wrong(doc, request)}`,
          label: `Change ${request.name}`,
        };
      },
    ),
    agentFunction<Doc>(
      'move_request',
      'Moves a request to another place in the list.',
      { request: REQUEST, place: { type: 'integer', minimum: 1, description: 'Its place, counted from 1.' } },
      ['request', 'place'],
      (before, args) => {
        const doc = copyOf(before);
        const request = nth(doc.requests, requestAt(doc, args));
        moveRequest(doc, request.id, (numberArg(args, 'place', true) ?? 1) - 1);
        return {
          document: doc,
          said: `"${request.name}" is number ${doc.requests.indexOf(request) + 1} of ${doc.requests.length}.`,
          label: `Move ${request.name}`,
        };
      },
    ),
    agentFunction<Doc>(
      'remove_request',
      'Takes a request away, with its checks.',
      { request: REQUEST },
      ['request'],
      (before, args) => {
        const doc = copyOf(before);
        const [request] = leading(doc.requests.splice(requestAt(doc, args), 1), 1);
        return { document: doc, said: `Removed "${request.name}".`, label: `Remove ${request.name}` };
      },
    ),
    agentFunction<Doc>(
      'set_variable',
      'Adds a variable, or changes the one of that name. A secret has no value here: each person sets their own on the page, and it is never in the file.',
      {
        name: { type: 'string', description: 'Its name, as a request names it between {{ and }}.' },
        value: { type: 'string', description: 'Its value; not for a secret.' },
        secret: { type: 'boolean', description: 'Whether it is a secret, as a key or a password.' },
      },
      ['name'],
      (before, args) => {
        const doc = copyOf(before);
        const name = textArg(args, 'name');
        const secret = args.secret === undefined ? undefined : args.secret === true;
        if (secret && typeof args.value === 'string' && args.value) {
          throw new Error(
            'The value of a secret is not kept in the document: leave value out, and ask the person to set it under Variables.',
          );
        }
        const variable = setVariable(doc, name, typeof args.value === 'string' ? args.value : undefined, secret);
        return {
          document: doc,
          said: variable.secret
            ? `{{${name}}} is a secret: ask the person to set its value under Variables.`
            : `{{${name}}} is ${JSON.stringify(variable.value ?? '')}.`,
          label: `Set ${name}`,
        };
      },
    ),
    agentFunction<Doc>(
      'remove_variable',
      'Takes a variable away. A request that names it cannot be sent until it is there again.',
      { variable: { type: 'string', description: 'Its name, or its id.' } },
      ['variable'],
      (before, args) => {
        const doc = copyOf(before);
        const list = doc.variables ?? [];
        const [variable] = leading(
          list.splice(
            namedIn(
              list,
              textArg(args, 'variable'),
              'variable',
              one => one.id,
              one => one.name,
            ),
            1,
          ),
          1,
        );
        if (!list.length) {
          delete doc.variables;
        }
        return { document: doc, said: `Removed {{${variable.name}}}.`, label: `Remove ${variable.name}` };
      },
    ),
  ];
  return {
    name: protocol.agent,
    about: `${protocol.about} What several requests share is a variable, named as {{name}}; a key or a password is a secret variable, whose value each person sets and nobody else reads. Read the requests before you change them, and send one with ${protocol.agent}_send to see what it answers.${protocol.talks ? ` To talk with a service in turns, connect with ${protocol.agent}_open, then use ${protocol.agent}_say and ${protocol.agent}_heard, and disconnect with ${protocol.agent}_hang_up.` : ''}`,
    read: source => {
      const doc = source.trim() ? form.read(source) : emptyDocument();
      if (!isNetDocument(doc)) {
        throw new Error(`The ${protocol.label} has requests and the variables they share.`);
      }
      return doc;
    },
    write: form.write,
    describe: doc => describe(protocol, doc),
    functions: withMeta(functions, metaOf),
  };
}
