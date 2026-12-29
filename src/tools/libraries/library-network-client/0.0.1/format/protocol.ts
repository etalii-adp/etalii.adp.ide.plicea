/* What a network client says of its protocol, once: the fields of a request, each with what it holds, where it stands on
   the page and what the agent is told of it. The page that edits a request, what is checked in the file, what the agent
   may give and what a collaboration shares are all made of it, so that a protocol adds a field in one place. */
import type { AgentParameter } from '../../../../../core/platform/service/agent';
import type { Comparison, Measure, NetRequest } from '../document';
import { asText } from '../../../../../core/platform/texts/as-text';

/** What a field holds: a line, a text of several lines, one of some words, a number, yes or no, names with their values,
    or messages. */
export type FieldForm = 'line' | 'text' | 'choice' | 'number' | 'flag' | 'pairs' | 'messages';
export interface Field {
  readonly key: string;
  readonly label: string;
  readonly form: FieldForm;
  /** the tab it stands on; none for what stands in the line of the address, before Send */
  readonly tab?: string;
  /** what the agent is told of it, and a person reads as its tooltip */
  readonly about: string;
  /** what shows in it while it is empty */
  readonly hint?: string;
  readonly choices?: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  /** what holds where the request says nothing */
  readonly usual?: string | number | boolean;
  readonly least?: number;
  readonly most?: number;
  /** it counts only where another field has one of some values, as a password where the authorization is basic */
  readonly when?: { readonly key: string; readonly is: readonly string[] };
  /** without it nothing can be sent */
  readonly needed?: boolean;
  /** what it holds is nobody else's, so that the file should name a secret variable in its place */
  readonly secret?: boolean;
  /** the service of the tool can say what it may hold, as the methods of a gRPC service (service/calls.ts, suggest) */
  readonly suggests?: boolean;
  /** its messages are texts alone, and never bytes */
  readonly plain?: boolean;
}
/** What a field may hold, as the service of the tool says it, and the fields that go with it, which it sets where they are
    empty: the message a method takes. */
export interface Suggestion {
  readonly value: string;
  readonly label: string;
  readonly sets?: Readonly<Record<string, unknown>>;
}
export interface Protocol {
  /** the type of the tool, as adp/network-client-rest, and the name of its kind */
  readonly type: string;
  readonly kind: string;
  /** what the tool is called, and the name its agent functions begin with */
  readonly label: string;
  readonly agent: string;
  /** what the agent is told of its documents */
  readonly about: string;
  readonly fields: readonly Field[];
  /** the few letters before the name of a request in the list, as GET, and the address it goes to */
  readonly badge: (request: NetRequest) => string;
  readonly address: (request: NetRequest) => string;
  /** what of an answer can be checked */
  readonly measures: readonly Measure[];
  /** what a good answer is where a request says nothing of it, in words */
  readonly usually: string;
  /** what Status is called in it, and an example of one */
  readonly status?: string;
  /** whether a connection can be kept open to talk over, as a WebSocket's */
  readonly talks?: boolean;
}

export const NAMES_OF_MEASURES: Readonly<Record<Measure, string>> = {
  status: 'Status',
  header: 'Header',
  json: 'JSON value',
  text: 'Text',
  hex: 'Bytes in hex',
  schema: 'JSON schema',
  time: 'Time in ms',
  size: 'Size in bytes',
  count: 'Messages',
};
export const NAMES_OF_COMPARISONS: Readonly<Record<Comparison, string>> = {
  equals: 'is',
  differs: 'is not',
  contains: 'contains',
  lacks: 'does not contain',
  matches: 'matches',
  above: 'is above',
  below: 'is below',
  exists: 'is there',
  missing: 'is not there',
  fits: 'fits',
};
const NUMBERS: readonly Comparison[] = ['below', 'above', 'equals', 'differs'];
const TEXTS: readonly Comparison[] = ['contains', 'lacks', 'equals', 'differs', 'matches'];
/** What each measure can be held to, the usual one first. */
export const COMPARISONS: Readonly<Record<Measure, readonly Comparison[]>> = {
  status: ['equals', 'differs', 'below', 'above', 'matches'],
  header: ['equals', 'differs', 'contains', 'lacks', 'matches', 'exists', 'missing'],
  json: ['equals', 'differs', 'contains', 'lacks', 'matches', 'above', 'below', 'exists', 'missing'],
  text: TEXTS,
  hex: TEXTS,
  schema: ['fits'],
  time: NUMBERS,
  size: NUMBERS,
  count: NUMBERS,
};
/** The measures that look at one of many, and what names it. */
export const AT: Partial<Readonly<Record<Measure, string>>> = { header: 'Header name', json: 'Path, as data[0].id' };
/** The comparisons that need nothing to compare with. */
export const ALONE: ReadonlySet<Comparison> = new Set(['exists', 'missing']);

/** The value of a field of a request, or what holds where it says nothing. */
export const valueOf = (field: Field, request: NetRequest): unknown => request[field.key] ?? field.usual;
/** Whether a field counts for a request. */
export function counts(protocol: Protocol, field: Field, request: NetRequest): boolean {
  const { when } = field;
  if (!when) {
    return true;
  }
  const other = protocol.fields.find(one => one.key === when.key);
  return !!other && counts(protocol, other, request) && when.is.includes(asText(valueOf(other, request)));
}
/** The tabs of the fields, in the order they are said. */
export const tabsOf = (protocol: Protocol): string[] => [
  ...new Set(protocol.fields.flatMap(field => (field.tab ? [field.tab] : []))),
];

/** A field as a parameter of an agent function. */
export function parameterOf(field: Field): AgentParameter {
  const description = field.about;
  switch (field.form) {
    case 'choice':
      return { type: 'string', enum: (field.choices ?? []).map(one => one.value), description };
    case 'number':
      return {
        type: 'number',
        description,
        ...(field.least === undefined ? {} : { minimum: field.least }),
        ...(field.most === undefined ? {} : { maximum: field.most }),
      };
    case 'flag':
      return { type: 'boolean', description };
    case 'pairs':
      return {
        type: 'array',
        description: `${description} All of them: the list takes the place of the one there was.`,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Its name.' },
            value: { type: 'string', description: 'Its value.' },
            off: { type: 'boolean', description: 'Whether it is kept without being sent.' },
          },
          required: ['name', 'value'],
        },
      };
    case 'messages':
      return {
        type: 'array',
        description: `${description} All of them: the list takes the place of the one there was.`,
        items: {
          type: 'object',
          properties: {
            value: { type: 'string', description: 'The message.' },
            ...(field.plain
              ? {}
              : {
                  as: {
                    type: 'string' as const,
                    enum: ['text', 'hex', 'base64'],
                    description: 'How the message is written: as the text it is, or as bytes in hex or base64.',
                  },
                }),
          },
          required: ['value'],
        },
      };
    default:
      return { type: 'string', description };
  }
}
/** Whether a value is what a field holds. */
export function isOf(field: Field, value: unknown): boolean {
  const isObject = (one: unknown): one is Record<string, unknown> =>
    typeof one === 'object' && one !== null && !Array.isArray(one);
  switch (field.form) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'flag':
      return typeof value === 'boolean';
    case 'pairs':
      return (
        Array.isArray(value) &&
        value.every(
          one =>
            isObject(one) &&
            typeof one.name === 'string' &&
            typeof one.value === 'string' &&
            (one.off === undefined || typeof one.off === 'boolean'),
        )
      );
    case 'messages':
      return (
        Array.isArray(value) &&
        value.every(
          one => isObject(one) && typeof one.value === 'string' && (one.as === undefined || typeof one.as === 'string'),
        )
      );
    default:
      return typeof value === 'string';
  }
}
/** What a field holds, in words. */
export const formSaid = (field: Field): string =>
  ({
    line: 'a text',
    text: 'a text',
    choice: 'a text',
    number: 'a number',
    flag: 'true or false',
    pairs: 'a list of names with values',
    messages: 'a list of messages',
  })[field.form];
