/* What is wrong with the document of a network client, whatever its protocol: what keeps a request from being sent, a
   check from being held, and what is nobody else's written in the file. A file whose form is wrong is no document at
   all, which the tool's reads.ts says (formFault). */
import {
  document as documentOf,
  first,
  flag,
  list,
  maybe,
  needed,
  not,
  number,
  object,
  text,
} from '../../../../../core/platform/client/reading';
import type { NetDocument, NetRequest, Rule } from '../document';
import { ALONE, AT, COMPARISONS, counts, formSaid, isOf, NAMES_OF_MEASURES, valueOf, type Protocol } from './protocol';
import { fromBase64, fromHex } from './bytes';
import type { Message, Pair } from '../document';
import { namesIn, variableNamed } from './variables';
import { asText } from '../../../../../core/platform/texts/as-text';

type Fault = string;
const variable = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.value, `${at}.value`, text),
    maybe(members.secret, `${at}.secret`, flag),
  ),
);
const rule = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.of, `${at}.of`, text),
    needed(members.is, `${at}.is`, text),
    maybe(members.at, `${at}.at`, text),
    maybe(members.value, `${at}.value`, text),
  ),
);
/** What keeps the tool of a protocol from reading a document: the client/reads.ts of each tool. */
export const readsOf = (protocol: Protocol): ((value: unknown) => Fault | undefined) => {
  const request = object((members, at) =>
    first(
      needed(members.id, `${at}.id`, text),
      needed(members.name, `${at}.name`, text),
      maybe(members.description, `${at}.description`, text),
      maybe(members.checks, `${at}.checks`, list(rule)),
      ...protocol.fields.map(field =>
        maybe(members[field.key], `${at}.${field.key}`, (value, path) =>
          isOf(field, value) ? undefined : not(path, formSaid(field)),
        ),
      ),
    ),
  );
  return documentOf(doc =>
    first(
      needed(doc.client, 'client', number),
      maybe(doc.variables, 'variables', list(variable)),
      needed(doc.requests, 'requests', list(request)),
    ),
  );
};

export interface NetFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
}

/* a text that names a variable is what it is only once it is sent */
const isNamed = (value: string): boolean => value.includes('{{');

function ruleFault(protocol: Protocol, rule: Rule): string | undefined {
  if (!protocol.measures.includes(rule.of)) {
    return `looks at "${rule.of}", which is none of ${protocol.measures.join(', ')}`;
  }
  const what = NAMES_OF_MEASURES[rule.of];
  if (!COMPARISONS[rule.of].includes(rule.is)) {
    return `holds ${what} to "${rule.is}", which is none of ${COMPARISONS[rule.of].join(', ')}`;
  }
  if (AT[rule.of] && !rule.at?.trim()) {
    return `of a ${what} does not say which`;
  }
  const value = rule.value ?? '';
  if (!ALONE.has(rule.is) && !value.trim() && rule.is !== 'equals' && rule.is !== 'differs') {
    return `of ${what} has nothing to compare with`;
  }
  if (isNamed(value)) {
    return undefined;
  }
  if ((rule.is === 'above' || rule.is === 'below') && !Number.isFinite(Number(value))) {
    return `compares ${what} with "${value}", which is no number`;
  }
  if (rule.is === 'matches') {
    try {
      new RegExp(value);
    } catch {
      return `of ${what} is no regular expression: ${value}`;
    }
  }
  if (rule.is === 'fits') {
    try {
      JSON.parse(value);
    } catch {
      return 'has a JSON schema that is no JSON';
    }
  }
  return undefined;
}

/* headers that say who a person is, whose value belongs in a secret */
const OWN = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token)$/i;
function requestFindings(protocol: Protocol, doc: NetDocument, request: NetRequest): NetFinding[] {
  const called = `"${request.name || request.id}"`;
  const found: NetFinding[] = [];
  const say = (severity: NetFinding['severity'], words: string): void => {
    found.push({ severity, message: `${called} ${words}.` });
  };
  for (const field of protocol.fields.filter(one => counts(protocol, one, request))) {
    const value = valueOf(field, request);
    if (field.needed && !asText(value).trim()) {
      say('warning', `has no ${field.label.toLowerCase()} yet, so it cannot be sent`);
    }
    if (field.form === 'choice' && value !== undefined && !field.choices?.some(one => one.value === value)) {
      say(
        'error',
        `has "${asText(value)}" as its ${field.label.toLowerCase()}, which is none of ${(field.choices ?? []).map(one => one.value).join(', ')}`,
      );
    }
    if (
      field.form === 'number' &&
      typeof value === 'number' &&
      ((field.least !== undefined && value < field.least) || (field.most !== undefined && value > field.most))
    ) {
      say('error', `has ${value} as its ${field.label.toLowerCase()}, which is from ${field.least} to ${field.most}`);
    }
    if (field.secret && typeof value === 'string' && value && !isNamed(value)) {
      say(
        'warning',
        `has its ${field.label.toLowerCase()} in the file, where everyone who has the project reads it: make it a secret variable`,
      );
    }
    if (field.key === 'headers' || field.key === 'metadata') {
      for (const pair of (value as Pair[] | undefined) ?? []) {
        if (OWN.test(pair.name) && pair.value && !isNamed(pair.value)) {
          say(
            'warning',
            `has the value of ${pair.name} in the file, where everyone who has the project reads it: make it a secret variable`,
          );
        }
      }
    }
    if (field.form === 'messages') {
      for (const message of (value as Message[] | undefined) ?? []) {
        try {
          if (!isNamed(message.value)) {
            (message.as === 'hex' ? fromHex : message.as === 'base64' ? fromBase64 : String)(message.value);
          }
        } catch {
          say('error', `has a message that is not in ${message.as}: ${message.value.slice(0, 60)}`);
        }
      }
    }
  }
  for (const rule of request.checks ?? []) {
    const fault = ruleFault(protocol, rule);
    if (fault) {
      say('error', `has a check that ${fault}`);
    }
  }
  const { id: _, name: __, description: ___, ...sent } = request;
  for (const name of new Set(namesIn(sent))) {
    if (!variableNamed(doc, name)) {
      say('error', `names {{${name}}}, and there is no such variable`);
    }
  }
  return found;
}

/** Everything that is wrong with a document. */
export function findingsOf(protocol: Protocol, doc: NetDocument): NetFinding[] {
  const found: NetFinding[] = [];
  const ids = new Set<string>();
  for (const one of [...(doc.variables ?? []), ...doc.requests]) {
    if (ids.has(one.id)) {
      found.push({ severity: 'error', message: `Two of its requests and variables have the id ${one.id}.` });
    }
    ids.add(one.id);
  }
  const names = new Set<string>();
  for (const one of doc.variables ?? []) {
    if (!one.name.trim() || /[{}]/.test(one.name)) {
      found.push({ severity: 'error', message: `A variable is called "${one.name}", which no request can name.` });
    } else if (names.has(one.name)) {
      found.push({ severity: 'error', message: `Two variables are called "${one.name}": the first one counts.` });
    }
    names.add(one.name);
    if (one.secret && one.value) {
      found.push({
        severity: 'warning',
        message: `The secret "${one.name}" has its value in the file, where everyone who has the project reads it. Clear it, and set it under Variables.`,
      });
    }
  }
  return [...found, ...doc.requests.flatMap(request => requestFindings(protocol, doc, request))];
}
