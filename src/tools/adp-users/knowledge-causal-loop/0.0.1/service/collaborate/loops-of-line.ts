/* Reads what is shared of a causal loop diagram from its line, and refuses what is out of shape. */
import { newShortGuid } from '../../../../../../core/platform/ids';
import type {
  LoopsObject,
  LoopsScenarioChanges,
  LoopsScenarioLink,
  LoopsScenarioLoop,
  LoopsScenarioValue,
  LoopsScenarioVariable,
} from './objects';

/* an id a variable or a loop may have: what an id of the protocol may be, of letters, digits, - and _, short enough
   that the id of a link, which joins two, is one too */
export const ID = /^[A-Za-z0-9_-]{1,31}$/;
/* a new id of a variable or a loop: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newLoopsId = newShortGuid;
/* the id of the link from one variable to another */
export const linkId = (from: string, to: string): string => `${from}.${to}`;

const MOST_TEXT = 100_000;
/* the most variables a loop runs through */
export const MOST_MEMBERS = 1000;
const INSPECTIONS = new Set(['neutral', 'full', 'empty', 'middle']);
const KEYS = {
  v: new Set(['id', 't', 'name', 'x', 'y', 'link', 'inspect', 'pressure']),
  l: new Set(['id', 't', 'from', 'to', 'sign', 'delay', 'flipped']),
  o: new Set(['id', 't', 'name', 'loop', 'x', 'y', 'members']),
  s: new Set(['id', 't', 'name', 'values', 'variables', 'links', 'loops', 'selected']),
} as const;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
/* a value from 0 to 1, as a pressure is */
const isShare = (value: unknown): value is number => isNumber(value) && value >= 0 && value <= 1;
/* the overwrites of a scenario: each of a variable named by its id, a pressure from 0 to 1 and an impact */
const isValues = (value: unknown): value is LoopsScenarioValue[] =>
  Array.isArray(value) &&
  value.every(one => {
    if (typeof one !== 'object' || one === null || Array.isArray(one)) {
      return false;
    }
    const each = one as LoopsScenarioValue;
    return (
      typeof each.variable === 'string' &&
      (each.pressure === undefined || isShare(each.pressure)) &&
      (each.impact === undefined || isNumber(each.impact))
    );
  });

/* a list of objects, each of only the members it may have, each of what it may be */
const isListOf = (
  value: unknown,
  keys: ReadonlySet<string>,
  fits: (one: Record<string, unknown>) => boolean,
): boolean =>
  Array.isArray(value) &&
  value.length <= MOST_MEMBERS &&
  value.every(
    (one: unknown) =>
      typeof one === 'object' &&
      one !== null &&
      !Array.isArray(one) &&
      Object.keys(one).every(key => keys.has(key)) &&
      fits(one as Record<string, unknown>),
  );
const isTrue = (value: unknown): boolean => value === undefined || value === true;
const isMaybe = (value: unknown, is: (value: unknown) => boolean): boolean => value === undefined || is(value);
const isMembers = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length <= MOST_MEMBERS &&
  value.every(member => typeof member === 'string' && ID.test(member));
/* what a scenario changes of the variables, the arrows and the loops of the diagram */
export const isScenarioVariables = (value: unknown): value is LoopsScenarioVariable[] =>
  isListOf(
    value,
    new Set(['id', 'added', 'removed', 'name', 'x', 'y', 'link', 'inspect']),
    one =>
      typeof one.id === 'string' &&
      ID.test(one.id) &&
      isTrue(one.added) &&
      isTrue(one.removed) &&
      isMaybe(one.name, isText) &&
      isMaybe(one.x, isNumber) &&
      isMaybe(one.y, isNumber) &&
      isMaybe(one.link, isText) &&
      isMaybe(one.inspect, inspect => typeof inspect === 'string' && INSPECTIONS.has(inspect)),
  );
export const isScenarioLinks = (value: unknown): value is LoopsScenarioLink[] =>
  isListOf(
    value,
    new Set(['from', 'to', 'added', 'removed', 'sign', 'delay', 'flipped']),
    one =>
      typeof one.from === 'string' &&
      ID.test(one.from) &&
      typeof one.to === 'string' &&
      ID.test(one.to) &&
      isTrue(one.added) &&
      isTrue(one.removed) &&
      isMaybe(one.sign, sign => sign === '+' || sign === '-') &&
      isMaybe(one.delay, delay => typeof delay === 'boolean') &&
      isMaybe(one.flipped, flipped => typeof flipped === 'boolean'),
  );
export const isScenarioLoops = (value: unknown): value is LoopsScenarioLoop[] =>
  isListOf(
    value,
    new Set(['id', 'added', 'removed', 'name', 'type', 'x', 'y', 'members']),
    one =>
      typeof one.id === 'string' &&
      ID.test(one.id) &&
      isTrue(one.added) &&
      isTrue(one.removed) &&
      isMaybe(one.name, isText) &&
      isMaybe(one.type, type => type === 'R' || type === 'B') &&
      isMaybe(one.x, isNumber) &&
      isMaybe(one.y, isNumber) &&
      isMaybe(one.members, isMembers),
  );
/* what a scenario changes, each of its members in one order, so that the same change is the same line */
export const changesOf = (scenario: LoopsScenarioChanges): LoopsScenarioChanges => ({
  ...(scenario.variables?.length
    ? {
        variables: scenario.variables.map(one => ({
          id: one.id,
          ...(one.added ? { added: true as const } : {}),
          ...(one.removed ? { removed: true as const } : {}),
          ...(one.name !== undefined ? { name: one.name } : {}),
          ...(one.x !== undefined ? { x: one.x } : {}),
          ...(one.y !== undefined ? { y: one.y } : {}),
          ...(one.link !== undefined ? { link: one.link } : {}),
          ...(one.inspect !== undefined ? { inspect: one.inspect } : {}),
        })),
      }
    : {}),
  ...(scenario.links?.length
    ? {
        links: scenario.links.map(one => ({
          from: one.from,
          to: one.to,
          ...(one.added ? { added: true as const } : {}),
          ...(one.removed ? { removed: true as const } : {}),
          ...(one.sign !== undefined ? { sign: one.sign } : {}),
          ...(one.delay !== undefined ? { delay: one.delay } : {}),
          ...(one.flipped !== undefined ? { flipped: one.flipped } : {}),
        })),
      }
    : {}),
  ...(scenario.loops?.length
    ? {
        loops: scenario.loops.map(one => ({
          id: one.id,
          ...(one.added ? { added: true as const } : {}),
          ...(one.removed ? { removed: true as const } : {}),
          ...(one.name !== undefined ? { name: one.name } : {}),
          ...(one.type !== undefined ? { type: one.type } : {}),
          ...(one.x !== undefined ? { x: one.x } : {}),
          ...(one.y !== undefined ? { y: one.y } : {}),
          ...(one.members ? { members: [...one.members] } : {}),
        })),
      }
    : {}),
});
/* the ids of the variables a scenario adds */
export const addedBy = (scenario: LoopsScenarioChanges): string[] =>
  (scenario.variables ?? []).flatMap(one => (one.added ? [one.id] : []));

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfLoops(object: LoopsObject): string {
  switch (object.t) {
    case 'v':
      return JSON.stringify({
        id: object.id,
        t: 'v',
        name: object.name,
        x: object.x,
        y: object.y,
        ...(object.link !== undefined ? { link: object.link } : {}),
        ...(object.inspect !== undefined ? { inspect: object.inspect } : {}),
        ...(object.pressure !== undefined ? { pressure: object.pressure } : {}),
      });
    case 'l':
      return JSON.stringify({
        id: object.id,
        t: 'l',
        from: object.from,
        to: object.to,
        sign: object.sign,
        ...(object.delay ? { delay: true } : {}),
        ...(object.flipped ? { flipped: true } : {}),
      });
    case 'o':
      return JSON.stringify({
        id: object.id,
        t: 'o',
        name: object.name,
        loop: object.loop,
        x: object.x,
        y: object.y,
        ...(object.members ? { members: object.members } : {}),
      });
    case 's':
      return JSON.stringify({
        id: object.id,
        t: 's',
        name: object.name,
        ...(object.values?.length
          ? {
              values: object.values.map(one => ({
                variable: one.variable,
                ...(one.pressure !== undefined ? { pressure: one.pressure } : {}),
                ...(one.impact !== undefined ? { impact: one.impact } : {}),
              })),
            }
          : {}),
        ...changesOf(object),
        ...(object.selected ? { selected: true } : {}),
      });
  }
}
/* the object a line holds, where it is one a causal loop diagram can hold */
export function loopsOfLine(line: string): LoopsObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'v' && t !== 'l' && t !== 'o' && t !== 's') {
    return undefined;
  }
  if (Object.keys(object).some(key => !KEYS[t].has(key))) {
    return undefined;
  }
  if (typeof object.id !== 'string') {
    return undefined;
  }
  if (t === 'l') {
    if (typeof object.from !== 'string' || !ID.test(object.from)) {
      return undefined;
    }
    if (typeof object.to !== 'string' || !ID.test(object.to) || object.to === object.from) {
      return undefined;
    }
    if (object.id !== linkId(object.from, object.to)) {
      return undefined;
    }
    if (object.sign !== '+' && object.sign !== '-') {
      return undefined;
    }
    if (object.delay !== undefined && object.delay !== true) {
      return undefined;
    }
    if (object.flipped !== undefined && object.flipped !== true) {
      return undefined;
    }
    return object as unknown as LoopsObject;
  }
  if (t === 's') {
    if (!ID.test(object.id) || !isText(object.name)) {
      return undefined;
    }
    if (object.values !== undefined && !isValues(object.values)) {
      return undefined;
    }
    if (object.variables !== undefined && !isScenarioVariables(object.variables)) {
      return undefined;
    }
    if (object.links !== undefined && !isScenarioLinks(object.links)) {
      return undefined;
    }
    if (object.loops !== undefined && !isScenarioLoops(object.loops)) {
      return undefined;
    }
    if (object.selected !== undefined && object.selected !== true) {
      return undefined;
    }
    return object as unknown as LoopsObject;
  }
  if (!ID.test(object.id) || !isText(object.name) || !isNumber(object.x) || !isNumber(object.y)) {
    return undefined;
  }
  if (t === 'v') {
    if (object.link !== undefined && !isText(object.link)) {
      return undefined;
    }
    if (object.inspect !== undefined && (typeof object.inspect !== 'string' || !INSPECTIONS.has(object.inspect))) {
      return undefined;
    }
    if (object.pressure !== undefined && !isShare(object.pressure)) {
      return undefined;
    }
    return object as unknown as LoopsObject;
  }
  if (object.loop !== 'R' && object.loop !== 'B') {
    return undefined;
  }
  const members = object.members;
  if (
    members !== undefined &&
    !(
      Array.isArray(members) &&
      members.length <= MOST_MEMBERS &&
      members.every(member => typeof member === 'string' && ID.test(member))
    )
  ) {
    return undefined;
  }
  return object as unknown as LoopsObject;
}
