/* What the agent is told of an organization, and how it names a unit and a line. */
import type { LineKind, OrgDocument, UnitKind } from '../../document';
import { namedIn, textArg } from '../../../../../../core/platform/service/agent-kit';
import {
  LINE_TYPES,
  LINE_TYPE_NAMES,
  TYPES,
  UNIT_TYPES,
  childrenOf,
  parentOf,
  topsOf,
  unitOf,
} from '../../format/operations';
import { leading, nth, perhaps } from '../../../../../../core/platform/present';
import { drop } from '../../../../../../core/platform/drop';
import { findingsOf } from '../../format/folds-lines-and-findings';

export type Doc = OrgDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the place of a unit, by its id or its name */
export const unitNamed = (doc: Doc, named: string): number =>
  namedIn(
    doc.units,
    named,
    'unit',
    unit => unit.id,
    unit => unit.name,
  );
export const nameOf = (doc: Doc, id: string): string => doc.units[unitOf(doc, id)]?.name ?? `${id} (no such unit)`;
/* what a line of a type says between its units; a type someone wrote in the file and the tool does not know, as it is */
const saysOf = (type: Doc['lines'][number]['type']): string => perhaps(LINE_TYPES[type])?.says ?? type;
const linesSaid = (doc: Doc): string =>
  doc.lines.length
    ? `The lines are: ${doc.lines.map(line => `${line.id} (${nameOf(doc, line.from)} ${saysOf(line.type)} ${nameOf(doc, line.to)})`).join(', ')}.`
    : 'There are no lines yet.';

/* a type of unit, where one is given; undefined where none is */
export function typeArg(args: Args, name = 'type'): UnitKind | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && Object.hasOwn(TYPES, value)) {
    return value as UnitKind;
  }
  throw new Error(`${name} is one of ${UNIT_TYPES.join(', ')}.`);
}
/* An argument of the agent that is a type of line. */
export function lineTypeArg(args: Args): LineKind | undefined {
  const value = args.type;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && Object.hasOwn(LINE_TYPES, value)) {
    return value as LineKind;
  }
  throw new Error(`type is one of ${LINE_TYPE_NAMES.join(', ')}.`);
}
/* An argument of the agent that is yes or no. */
export function booleanArg(args: Args, name: string): boolean | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  throw new Error(`${name} is true or false.`);
}
/* the place of a line: by its id, or by the units it joins (and its type, where they have several) */
export function lineNamed(doc: Doc, args: Args): number {
  const id = textArg(args, 'line', true);
  if (id) {
    const at = doc.lines.findIndex(line => line.id === id);
    if (at < 0) {
      throw new Error(`No line has the id "${id}". ${linesSaid(doc)}`);
    }
    return at;
  }
  const [from, to] = [textArg(args, 'from', true), textArg(args, 'to', true)];
  if (!from || !to) {
    throw new Error('Name a line by its id (line), or by its two units (from and to).');
  }
  const [one, other] = [nth(doc.units, unitNamed(doc, from)).id, nth(doc.units, unitNamed(doc, to)).id];
  const type = lineTypeArg(args);
  const found = doc.lines.flatMap((line, at) =>
    line.from === one && line.to === other && (!type || line.type === type) ? [at] : [],
  );
  if (!found.length) {
    throw new Error(`No line goes from "${nameOf(doc, one)}" to "${nameOf(doc, other)}".`);
  }
  if (found.length > 1) {
    throw new Error('Several lines join those two: name one by its id, or give its type.');
  }
  return nth(found, 0);
}

/* sets what a unit says besides its name and type, as given: an empty text takes it away */
export function setDetails(doc: Doc, at: number, args: Args): string[] {
  const unit = nth(doc.units, at);
  const said: string[] = [];
  for (const key of ['lead', 'role', 'about', 'link'] as const) {
    const value = args[key];
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value !== 'string') {
      throw new Error(`${key} is a text; "" takes it away.`);
    }
    if (value.trim()) {
      unit[key] = value.trim();
    } else {
      drop(unit, key);
    }
    said.push(value.trim() ? `its ${key} set` : `its ${key} taken away`);
  }
  return said;
}

/* the chart in words: each unit under the one it belongs to, with its lines, and what is wrong with it */
export function describe(doc: Doc): string {
  const lines: string[] = [
    `Units (${doc.units.length}), each under the unit it belongs to, with its id, its type and who leads it or a person's role:`,
  ];
  if (!doc.units.length) {
    lines.push('- none yet');
  }
  const say = (at: number, depth: number): void => {
    const unit = nth(doc.units, at);
    const bits = [
      `id ${unit.id}`,
      unit.type,
      unit.lead ? `${unit.type === 'position' ? 'held by' : 'led by'} ${JSON.stringify(unit.lead)}` : '',
      unit.role ? `role ${JSON.stringify(unit.role)}` : '',
      unit.about ? `about ${JSON.stringify(unit.about)}` : '',
      unit.link ? `link: ${unit.link}` : '',
      unit.folded ? 'what is under it is hidden' : '',
    ].filter(Boolean);
    lines.push(`${'  '.repeat(depth)}- "${unit.name}" (${bits.join(', ')})`);
    for (const child of childrenOf(doc, at)) {
      say(child, depth + 1);
    }
  };
  for (const top of topsOf(doc)) {
    say(top, 0);
  }
  if (doc.lines.length) {
    lines.push('', 'Lines beside the hierarchy:');
    for (const line of doc.lines) {
      lines.push(
        `- "${nameOf(doc, line.from)}" ${saysOf(line.type)} "${nameOf(doc, line.to)}" (line ${line.id}, ${line.type}${line.label ? `, ${JSON.stringify(line.label)}` : ''})`,
      );
    }
  }
  const findings = findingsOf(doc);
  if (findings.length) {
    lines.push('', 'What is wrong with it:', ...findings.map(finding => `- ${finding.message}`));
  }
  return lines.join('\n');
}

export const UNIT = {
  type: 'string',
  description: 'A unit: its id, or its name where no other unit has that name.',
} as const;
export const TYPE = {
  type: 'string',
  enum: UNIT_TYPES,
  description:
    'What the unit is. Of the structure: organization, division, department, team. Of the people: position (a role that someone holds), person. Logical, across the structure: function, committee, project.',
} as const;
export const LINE_TYPE = {
  type: 'string',
  enum: LINE_TYPE_NAMES,
  description:
    'What the line says: dotted (from reports with a dotted line to to), member (from is a member of to, as of a committee or a project), works-with (the two work together).',
} as const;
export const DETAILS = {
  lead: { type: 'string', description: 'Who leads the unit, or holds the position; "" takes it away.' },
  role: { type: 'string', description: 'A person\'s role, as their title; "" takes it away.' },
  about: { type: 'string', description: 'A few words of what it does; "" takes it away.' },
  link: { type: 'string', description: 'A link to another document or an https address; "" takes it away.' },
} as const;

/* moves a unit to a place among the units beside it under the same unit, counted from 0 */
export function placeAmong(doc: Doc, at: number, place: number): number {
  const parent = parentOf(doc, at);
  const siblings = (parent < 0 ? topsOf(doc) : childrenOf(doc, parent)).filter(one => one !== at);
  const before = siblings[Math.max(0, Math.min(place, siblings.length))];
  const [unit] = leading(doc.units.splice(at, 1), 1);
  if (before === undefined) {
    return doc.units.push(unit) - 1;
  }
  const to = before > at ? before - 1 : before;
  doc.units.splice(to, 0, unit);
  return to;
}
