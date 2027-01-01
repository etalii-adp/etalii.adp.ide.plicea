/* What the functions of the agent take, read and refused in words, and how a change of the model is answered. */
import type { AgentDone, AgentParameter } from '../../../../../../core/platform/service/agent';
import { numberArg, textArg, textsArg } from '../../../../../../core/platform/service/agent-kit';
import type { NewElement } from '../../format/edits/edit-making';
import { edited, type Edit } from '../../format/edits/edits';
import { modelOf } from '../../format/file';
import { findingsOf } from '../../format/findings';
import { KIND_NAMES, type KindName } from '../../format/schema/kinds';
import type { Look } from '../../format/shapes/shapes';
import type { Vec2 } from '../../format/shapes/vectors';
import { colorRead, nameOf } from '../../format/words';

export type Args = Readonly<Record<string, unknown>>;

export const POINT = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' } },
  required: ['x', 'y'],
} as const;
export const ID: AgentParameter = { type: 'string', description: 'The id of the element, as the model lists it.' };
export const IDS: AgentParameter = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  description: 'The ids of the elements.',
};
export const NAME: AgentParameter = { type: 'string', description: 'What it is called.' };
export const NEW = {
  name: NAME,
  storey: { type: 'string', description: 'The id of its storey; the lowest where it is left out.' },
  type: { type: 'string', description: 'The id of the type it is of. The measures of the type are its measures.' },
} as const satisfies Readonly<Record<string, AgentParameter>>;
export const inMeters = (description: string): AgentParameter => ({
  type: 'number',
  description: `${description}, in meters.`,
});
export const VALUE = {
  value: { type: 'number', description: 'The measure as a number, in meters. Give this or a formula.' },
  formula: {
    type: 'string',
    description:
      'The measure as a formula over the parameters, as WallHeight - 0.4: with + - * / ^, brackets, min, max, round, floor, ceil, abs, sqrt, and StoreyHeight for the height of its storey.',
  },
} as const satisfies Readonly<Record<string, AgentParameter>>;

/** A place of the plan, x and y in meters, or an error that names the argument. */
export function pointArg(value: unknown, name: string): Vec2 {
  const { x, y } = (value ?? {}) as { x?: unknown; y?: unknown };
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(`${name} is a place: an x and a y in meters.`);
  }
  return [x, y];
}
/** The corners the agent gave, in meters. */
export function cornersArg(args: Args): Vec2[] {
  const { corners } = args;
  if (!Array.isArray(corners)) {
    throw new Error('corners is a list of places.');
  }
  return corners.map(one => pointArg(one, 'Each corner'));
}
export const needed = (args: Args, name: string): number => {
  const value = numberArg(args, name);
  if (value === undefined) {
    throw new Error(`${name} is a number.`);
  }
  return value;
};
/** The ids of the elements the agent names. */
export function idsArg(args: Args): string[] {
  const ids = textsArg(args, 'elements');
  if (!ids.length) {
    throw new Error('elements names one element at least.');
  }
  return ids;
}
/** The kind of element the agent names. */
export function kindArg(args: Args): KindName {
  const said = textArg(args, 'kind');
  const kind = KIND_NAMES.find(one => one === said);
  if (!kind) {
    throw new Error(`kind is one of ${KIND_NAMES.join(', ')}.`);
  }
  return kind;
}
/** The color the agent gave, and how clear it is, where it gave one. */
export function lookArg(args: Args): Look | undefined {
  const said = textArg(args, 'color', true);
  if (!said) {
    return undefined;
  }
  const look = colorRead(said, numberArg(args, 'transparency') ?? 0);
  if (!look) {
    throw new Error('color is written as #rrggbb.');
  }
  return look;
}
/* a measure as a person gives it: a number, or a formula after = */
export function measured(args: Args): number | string {
  const formula = textArg(args, 'formula', true);
  const value = numberArg(args, 'value');
  if (!formula === (value === undefined)) {
    throw new Error('Give a value or a formula, and not both.');
  }
  return formula ? `=${formula.replace(/^=/, '')}` : (value ?? 0);
}
/* what a new element is given, the measures among the arguments by the names the model has for them */
export function given(args: Args, measures: Readonly<Record<string, string>> = {}): NewElement {
  const dims: Record<string, number> = {};
  for (const [name, measure] of Object.entries(measures)) {
    const value = numberArg(args, name);
    if (value !== undefined) {
      dims[measure] = value;
    }
  }
  const { measures: more } = args;
  for (const one of Array.isArray(more) ? (more as unknown[]) : []) {
    const { measure, value } = (one ?? {}) as { measure?: unknown; value?: unknown };
    if (typeof measure !== 'string' || typeof value !== 'number') {
      throw new Error('Each of measures is a measure and its value.');
    }
    dims[measure] = value;
  }
  const [name, storey, of] = ['name', 'storey', 'type'].map(one => textArg(args, one, true));
  return { dims, ...(name ? { name } : {}), ...(storey ? { storey } : {}), ...(of ? { of } : {}) };
}

export const MOST_WRONG = 8;
/* runs a change, and answers what it made and what is wrong in the model since */
export function changed(text: string, label: string, does: (edit: Edit) => unknown): AgentDone<string> {
  const { text: document, made } = edited(text, does);
  const model = modelOf(document);
  const ids = typeof made === 'string' ? [made] : Array.isArray(made) ? made.map(one => String(one)) : [];
  const before = new Set(findingsOf(text).map(one => one.message));
  const wrong = findingsOf(document).filter(one => !before.has(one.message));
  /* an error is a line that is no IFC, as one that leads to something of another kind than it has to */
  const broken = wrong.filter(one => one.severity === 'error').slice(0, MOST_WRONG);
  if (broken.length) {
    throw new Error(`Nothing was changed: the model would be wrong. ${broken.map(one => one.message).join('; ')}.`);
  }
  const said = ids.length
    ? `Made ${ids.map(id => `${id} (${nameOf(model, model.get(id))})`).join(', ')}.`
    : document === text
      ? 'Nothing had to change.'
      : 'Done.';
  return {
    said: [
      said,
      ...(wrong.length ? ['This is wrong in the model since:'] : []),
      ...wrong.slice(0, MOST_WRONG).map(one => `- ${one.message}`),
    ].join('\n'),
    document,
    label,
  };
}
