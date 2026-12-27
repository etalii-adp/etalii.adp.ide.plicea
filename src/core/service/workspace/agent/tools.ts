/* The functions of Plicea that the agent a person set may call (an experiment beyond etalii.adp spec 115, which
   offered none): finding the documents of a project whose tools offer the agent something, reading one, and the
   functions each such tool declares in its service/service.ts (src/core/platform/service/agent.ts). A function that changes a
   document is one command of the person who asked, named "Agent: ..." in History, so that Undo takes it back and every
   canvas that shows it follows. The same functions go to a model through its API (model.ts) and to a coding agent
   through MCP (mcp.ts). */
import type { AgentTool, AgentToolAnswer } from './function';
import type { AgentParameters, AgentSchema } from '../../../platform/service/agent';
import { perhaps } from '../../../platform/present';

export type { AgentTool, AgentToolAnswer };

/** The functions an agent is offered in a project, for the person who asks, and what it is told of them. */
export interface AgentTools {
  readonly tools: readonly AgentTool[];
  /* what the agent is told of the tools and of the item the person has open, beside what Plicea tells it */
  readonly context: string;
  run: (name: string, args: Readonly<Record<string, unknown>>) => Promise<AgentToolAnswer>;
}

export const ITEM = {
  type: 'string',
  description:
    'The id of the document, as list_items or list_documents gives it. Every call that reads or changes a document needs it.',
} as const;
/* the folder a file is in, from the project's root folder */
export const folderOf = (path: string): string => path.split('/').slice(0, -1).join('/');
export const MOST_LISTED = 200;
/* how much of a document no tool reads for the agent it is given as text */
export const MOST_TEXT = 40000;

/* what kind of value a schema takes, in words: as a parameter is said to be, and as each entry of a list is */
const KIND: Record<AgentSchema['type'], [one: string, many: string]> = {
  string: ['a string', 'texts'],
  number: ['a number', 'numbers'],
  integer: ['a whole number', 'whole numbers'],
  boolean: ['true or false', 'true or false'],
  array: ['a list', 'lists'],
  object: ['an object', 'objects'],
};
const kindText = (schema: AgentSchema): string =>
  schema.enum
    ? `one of ${schema.enum.map(one => JSON.stringify(one)).join(', ')}`
    : schema.type === 'array'
      ? `a list of ${schema.items ? (schema.items.type === 'array' ? `lists of ${KIND[schema.items.items?.type ?? 'string'][1]}` : KIND[schema.items.type][1]) : 'values'}`
      : KIND[schema.type][0];
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/* whether a value is of the type a schema takes, before what it holds */
function ofType(schema: AgentSchema, value: unknown): boolean {
  switch (schema.type) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isRecord(value);
  }
}
const shown = (value: unknown): string => {
  const said = perhaps(JSON.stringify(value)) ?? String(value);
  return said.length > 80 ? `${said.slice(0, 77)}...` : said;
};
const quoted = (path: string): string => `"${path}"`;
/* what is missing of an object, held to the members a schema needs: one that is not there, null, or an empty text */
const missingOf = (required: readonly string[] | undefined, value: Readonly<Record<string, unknown>>): string[] =>
  (required ?? []).filter(name => {
    const one = value[name];
    return one === undefined || one === null || (typeof one === 'string' && !one.trim());
  });
/** What is wrong with a value held to its schema, at every depth: its type, its choices, the bounds of a number, of a
    text and of a list, and of an object the members it needs and those it does not take; each by its path, as
    "nodes[3].text". Nothing where it fits. */
export function faultsOf(schema: AgentSchema, value: unknown, path: string): string[] {
  if (!ofType(schema, value)) {
    return [`${quoted(path)} must be ${kindText(schema)}, not ${shown(value)}`];
  }
  if (typeof value === 'string') {
    if (schema.enum && !schema.enum.includes(value)) {
      return [`${quoted(path)} must be ${kindText(schema)}, not ${shown(value)}`];
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      return [`${quoted(path)} must be ${schema.minLength} characters long at least`];
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      return [`${quoted(path)} must be ${schema.maxLength} characters long at most, not ${value.length}`];
    }
    return [];
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      return [`${quoted(path)} must be ${schema.minimum} or more, not ${value}`];
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      return [`${quoted(path)} must be ${schema.maximum} or less, not ${value}`];
    }
    return [];
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      return [`${quoted(path)} must hold ${schema.minItems} at least, not ${value.length}`];
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      return [
        `${quoted(path)} must hold ${schema.maxItems} at most, not ${value.length}: give the rest in further calls`,
      ];
    }
    const items = schema.items;
    return items ? value.flatMap((one: unknown, at) => faultsOf(items, one, `${path}[${at}]`)) : [];
  }
  if (isRecord(value) && schema.properties) {
    return membersOf(schema.properties, schema.required, value, `${path}.`);
  }
  return [];
}
/* what is wrong with the members of an object: those it needs and lacks, those of the wrong kind, those it does not take */
function membersOf(
  properties: Readonly<Record<string, AgentSchema>>,
  required: readonly string[] | undefined,
  value: Readonly<Record<string, unknown>>,
  prefix: string,
): string[] {
  const missing = missingOf(required, value);
  const unknown = Object.keys(value).filter(name => !Object.hasOwn(properties, name));
  return [
    ...missing.map(name =>
      `${quoted(prefix + name)} is missing${properties[name]?.description ? `: ${properties[name].description}` : ''}`.trim(),
    ),
    ...Object.entries(properties).flatMap(([name, schema]) =>
      value[name] === undefined || value[name] === null || missing.includes(name)
        ? []
        : faultsOf(schema, value[name], prefix + name),
    ),
    ...(unknown.length
      ? [
          `${prefix ? quoted(prefix.slice(0, -1)) : 'it'} takes no ${unknown.map(name => quoted(name)).join(', ')}; it takes ${Object.keys(
            properties,
          )
            .map(name => quoted(name))
            .join(', ')}`,
        ]
      : []),
  ];
}

/* the most faults an agent is told at once: enough to put a list right, few enough to read */
const MOST_FAULTS = 20;
/** What is wrong with what a function was given, held to its parameters at every depth: a parameter it needs that is
    missing or empty, one it does not take, a value of another kind, a choice it does not offer, a number, a text or
    a list beyond its bounds, and the same of every entry of a list and every member of an object. Nothing where it is
    whole. Every function is held to this before it runs, whoever calls it: a model through its API, or a coding agent
    through MCP or ACP, so that a function is given only what its parameters say. */
export function wrongArgs(parameters: AgentParameters, args: Readonly<Record<string, unknown>>): string | undefined {
  const said = membersOf(parameters.properties, parameters.required, args, '');
  if (!said.length) {
    return undefined;
  }
  const more = said.length > MOST_FAULTS ? `; and ${said.length - MOST_FAULTS} more` : '';
  return said.slice(0, MOST_FAULTS).join('; ') + more;
}
