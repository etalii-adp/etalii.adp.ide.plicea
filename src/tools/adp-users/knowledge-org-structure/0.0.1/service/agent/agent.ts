/* What the organization structure offers the agent a person set (src/core/platform/service/agent.ts): the chart in words,
   its units as the hierarchy they make with the lines beside it, and the functions that add, change, move and take away
   its units and lines, as a person does them on the canvas. A unit is named by its id, or by its name where no other
   unit has that name; a line by its id, or by the two units it joins. Every unit and line a function answers has an
   id, so that the agent can name it by its id afterwards and a chart that is shared changes that one. What a function
   is given is checked before anything changes, and a mistake is answered in words. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { meta } from './meta';
import type { LineKind, OrgDocument, UnitKind } from '../../document';
import {
  addLine,
  addUnit,
  childrenOf,
  findingsOf,
  LINE_TYPE_NAMES,
  LINE_TYPES,
  moveUnder,
  parentOf,
  removeUnit,
  topsOf,
  turnLine,
  TYPES,
  under,
  unitOf,
  UNIT_TYPES,
  whyNotLine,
  whyNotUnder,
} from '../../client/operations';
import { perhaps, present } from '../../../../../../core/platform/present';
import { drop } from '../../../../../../core/platform/drop';

type Doc = OrgDocument;
type Args = Readonly<Record<string, unknown>>;

/* the place of a unit, by its id or its name */
const unitNamed = (doc: Doc, named: string): number =>
  namedIn(
    doc.units,
    named,
    'unit',
    unit => unit.id,
    unit => unit.name,
  );
const nameOf = (doc: Doc, id: string): string => doc.units[unitOf(doc, id)]?.name ?? `${id} (no such unit)`;
/* what a line of a type says between its units; a type someone wrote in the file and the tool does not know, as it is */
const saysOf = (type: Doc['lines'][number]['type']): string => perhaps(LINE_TYPES[type])?.says ?? type;
const linesSaid = (doc: Doc): string =>
  doc.lines.length
    ? `The lines are: ${doc.lines.map(line => `${line.id} (${nameOf(doc, line.from)} ${saysOf(line.type)} ${nameOf(doc, line.to)})`).join(', ')}.`
    : 'There are no lines yet.';

/* a type of unit, where one is given; undefined where none is */
function typeArg(args: Args, name = 'type'): UnitKind | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && Object.hasOwn(TYPES, value)) {
    return value as UnitKind;
  }
  throw new Error(`${name} is one of ${UNIT_TYPES.join(', ')}.`);
}
function lineTypeArg(args: Args): LineKind | undefined {
  const value = args.type;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && Object.hasOwn(LINE_TYPES, value)) {
    return value as LineKind;
  }
  throw new Error(`type is one of ${LINE_TYPE_NAMES.join(', ')}.`);
}
function booleanArg(args: Args, name: string): boolean | undefined {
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
function lineNamed(doc: Doc, args: Args): number {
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
  const [one, other] = [doc.units[unitNamed(doc, from)].id, doc.units[unitNamed(doc, to)].id];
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
  return found[0];
}

/* sets what a unit says besides its name and type, as given: an empty text takes it away */
function setDetails(doc: Doc, at: number, args: Args): string[] {
  const unit = doc.units[at];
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
    const unit = doc.units[at];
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

const UNIT = {
  type: 'string',
  description: 'A unit: its id, or its name where no other unit has that name.',
} as const;
const TYPE = {
  type: 'string',
  enum: UNIT_TYPES,
  description:
    'What the unit is. Of the structure: organization, division, department, team. Of the people: position (a role that someone holds), person. Logical, across the structure: function, committee, project.',
} as const;
const LINE_TYPE = {
  type: 'string',
  enum: LINE_TYPE_NAMES,
  description:
    'What the line says: dotted (from reports with a dotted line to to), member (from is a member of to, as of a committee or a project), works-with (the two work together).',
} as const;
const DETAILS = {
  lead: { type: 'string', description: 'Who leads the unit, or holds the position; "" takes it away.' },
  role: { type: 'string', description: 'A person\'s role, as their title; "" takes it away.' },
  about: { type: 'string', description: 'A few words of what it does; "" takes it away.' },
  link: { type: 'string', description: 'A link to another document or an https address; "" takes it away.' },
} as const;

/* moves a unit to a place among the units beside it under the same unit, counted from 0 */
function placeAmong(doc: Doc, at: number, place: number): number {
  const parent = parentOf(doc, at);
  const siblings = (parent < 0 ? topsOf(doc) : childrenOf(doc, parent)).filter(one => one !== at);
  const before = siblings[Math.max(0, Math.min(place, siblings.length))];
  const [unit] = doc.units.splice(at, 1);
  if (before === undefined) {
    return doc.units.push(unit) - 1;
  }
  const to = before > at ? before - 1 : before;
  doc.units.splice(to, 0, unit);
  return to;
}

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_unit',
    'Adds a unit under another, or at the top where under is not given: an organization, a part of it, a position, a person, or a logical unit.',
    {
      name: { type: 'string', description: 'What it is called: the name of the unit or position, or of the person.' },
      type: TYPE,
      under: { ...UNIT, description: 'The unit it belongs to; at the top where it is not given.' },
      place: {
        type: 'integer',
        minimum: 0,
        description: 'Its place among the units beside it, counted from 0; last where it is not given.',
      },
      ...DETAILS,
    },
    ['name', 'type'],
    (before, args) => {
      const doc = copyOf(before);
      const name = textArg(args, 'name');
      const type = present(typeArg(args), 'typeArg(args)');
      const parentName = textArg(args, 'under', true);
      const parent = parentName ? doc.units[unitNamed(doc, parentName)].id : undefined;
      const place = numberArg(args, 'place', true);
      let at = Number(addUnit(doc, type, parent, name).slice(2));
      const said = setDetails(doc, at, args);
      if (place !== undefined) {
        at = placeAmong(doc, at, place);
      }
      const unit = doc.units[at];
      return {
        document: doc,
        said: `Added the ${type} "${name}" (id ${unit.id})${parent ? ` under "${nameOf(doc, parent)}"` : ' at the top'}${said.length ? `, ${said.join(', ')}` : ''}.`,
        label: `Add ${name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'import_units',
    `Imports many units at once, as one change, each under a unit of the chart or of the list, wherever it is in it, so that a whole organization is added in one call. A unit that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added is refused alone, with its place in the list and why; the others are imported. ${MOST_IMPORTED} at most in one call.`,
    {
      units: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The units to import, those a unit belongs to before or after it.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'What it is called.' },
            type: TYPE,
            key: {
              type: 'string',
              description:
                'A name of your own for it, unique in this list, by which another unit of the list names it in under.',
            },
            under: {
              type: 'string',
              description:
                'The unit it belongs to: of the chart (its id or name), or of this list (its key or name); at the top where it is not given.',
            },
            ...DETAILS,
          },
          required: ['name', 'type'],
        },
      },
    },
    ['units'],
    (before, args) => {
      const doc = copyOf(before);
      const made = new Map<number, string>();
      const keys = new Map<string, string>();
      const { taken, refused: refusedUnits } = importEach(args, 'units', (entry, place) => {
        const name = textArg(entry, 'name');
        const type = typeArg(entry);
        if (!type) {
          throw new Error(`type is one of ${UNIT_TYPES.join(', ')}.`);
        }
        const key = textArg(entry, 'key', true);
        if (key && keys.has(key)) {
          throw new Error(`the key "${key}" is an earlier unit's already.`);
        }
        textArg(entry, 'under', true);
        const at = Number(addUnit(doc, type, undefined, name).slice(2));
        setDetails(doc, at, entry);
        made.set(place, doc.units[at].id);
        if (key) {
          keys.set(key, doc.units[at].id);
        }
      });
      const refused = [...refusedUnits];
      /* what each belongs to, once every unit of the list is there, so that one may name a unit later in the list */
      for (const [place, id] of made) {
        const named = textArg((args.units as Args[])[place - 1], 'under', true);
        if (!named) {
          continue;
        }
        try {
          const parent = keys.get(named) ?? doc.units[unitNamed(doc, named)].id;
          const at = unitOf(doc, id);
          const why = whyNotUnder(doc, at, unitOf(doc, parent));
          if (why) {
            throw new Error(why);
          }
          doc.units[at].parent = parent;
        } catch (error) {
          refused.push(
            `${place}: it was not put under "${named}", and is at the top: ${(error instanceof Error ? error.message : String(error)).replace(/\.$/, '')}`,
          );
        }
      }
      return {
        document: doc,
        said: [`Imported ${taken} unit${taken === 1 ? '' : 's'}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: `Import ${taken} unit${taken === 1 ? '' : 's'}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_unit',
    'Changes a unit: its name, its type, who leads it, a role, what it does, its link, or whether what is under it is hidden. What is not given stays as it is.',
    {
      unit: UNIT,
      name: { type: 'string', description: 'What it is called now.' },
      type: TYPE,
      folded: { type: 'boolean', description: 'true hides what is under it, false shows it.' },
      ...DETAILS,
    },
    ['unit'],
    (before, args) => {
      const doc = copyOf(before);
      const at = unitNamed(doc, textArg(args, 'unit'));
      const unit = doc.units[at];
      const was = unit.name;
      const said: string[] = [];
      const name = textArg(args, 'name', true);
      if (name && name !== was) {
        unit.name = name;
        said.push(`it is called "${name}"`);
      }
      const type = typeArg(args);
      if (type && type !== unit.type) {
        unit.type = type;
        said.push(`it is a ${type}`);
      }
      const folded = booleanArg(args, 'folded');
      if (folded !== undefined) {
        if (folded && childrenOf(doc, at).length) {
          unit.folded = true;
        } else {
          delete unit.folded;
        }
        said.push(folded ? 'what is under it is hidden' : 'what is under it shows');
      }
      said.push(...setDetails(doc, at, args));
      if (!said.length) {
        throw new Error('Say what to change: name, type, lead, role, about, link or folded.');
      }
      return { document: doc, said: `Changed "${was}": ${said.join(', ')}.`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'move_unit',
    'Moves a unit, with everything under it: under another unit, to the top, or to another place among the units beside it.',
    {
      unit: UNIT,
      under: {
        ...UNIT,
        description:
          'The unit it goes under; "" moves it to the top; where not given it stays under the unit it is under.',
      },
      place: {
        type: 'integer',
        minimum: 0,
        description: 'Its place among the units beside it, counted from 0; last where it is not given.',
      },
    },
    ['unit'],
    (before, args) => {
      const doc = copyOf(before);
      let at = unitNamed(doc, textArg(args, 'unit'));
      const name = doc.units[at].name;
      const said: string[] = [];
      if (args.under !== undefined && args.under !== null) {
        if (typeof args.under !== 'string') {
          throw new Error('under is a text: a unit, or "" for the top.');
        }
        const parent = args.under.trim() ? unitNamed(doc, args.under.trim()) : undefined;
        const why = whyNotUnder(doc, at, parent);
        if (why) {
          throw new Error(why);
        }
        at = Number(moveUnder(doc, at, parent).slice(2));
        said.push(
          parent === undefined
            ? 'it is at the top'
            : `it is under "${nameOf(doc, present(doc.units[at].parent, 'doc.units[at].parent'))}"`,
        );
      }
      const place = numberArg(args, 'place', true);
      if (place !== undefined) {
        if (place < 0) {
          throw new Error('place is a whole number from 0.');
        }
        at = placeAmong(doc, at, place);
        said.push(`it is at place ${place} among the units beside it`);
      }
      if (!said.length) {
        throw new Error('Say where to move it: under, or place.');
      }
      return { document: doc, said: `Moved "${name}": ${said.join(', ')}.`, label: `Move ${name}` };
    },
  ),
  agentFunction<Doc>(
    'remove_unit',
    'Takes a unit away, with every unit under it and every line from or to any of them; or alone, where keep_units_under is true, the units under it going to the unit above it.',
    {
      unit: UNIT,
      keep_units_under: { type: 'boolean', description: 'true keeps the units under it, under the unit above it.' },
    },
    ['unit'],
    (before, args) => {
      const doc = copyOf(before);
      const at = unitNamed(doc, textArg(args, 'unit'));
      const unit = doc.units[at];
      const kept = booleanArg(args, 'keep_units_under') ?? false;
      const below = under(doc, at).length;
      removeUnit(doc, at, kept);
      return {
        document: doc,
        said: `Took "${unit.name}" away${below ? (kept ? `; the ${below === 1 ? 'unit' : `${below} units`} under it stayed` : `, with the ${below === 1 ? 'unit' : `${below} units`} under it`) : ''}.`,
        label: `Remove ${unit.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_line',
    'Draws a line beside the hierarchy from one unit to another: a dotted line of reporting, a membership of a logical unit, or working together.',
    {
      from: { ...UNIT, description: 'The unit the line starts at: the one that reports, or is a member.' },
      to: { ...UNIT, description: 'The unit the line goes to.' },
      type: LINE_TYPE,
      label: { type: 'string', description: 'A few words, shown over the line.' },
    },
    ['from', 'to', 'type'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [unitNamed(doc, textArg(args, 'from')), unitNamed(doc, textArg(args, 'to'))];
      const type = present(lineTypeArg(args), 'lineTypeArg(args)');
      const why = whyNotLine(doc, doc.units[from].id, doc.units[to].id, type);
      if (why) {
        throw new Error(why);
      }
      const made = doc.lines[Number(addLine(doc, from, to, type, textArg(args, 'label', true)).slice(2))];
      return {
        document: doc,
        said: `"${doc.units[from].name}" ${LINE_TYPES[type].says} "${doc.units[to].name}" now (line ${made.id}).`,
        label: `${LINE_TYPES[type].label}: ${doc.units[from].name} to ${doc.units[to].name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_line',
    'Changes a line: its type, its label, or its direction (turned round).',
    {
      line: { type: 'string', description: 'A line, by its id.' },
      from: { ...UNIT, description: 'Where no id is given: the unit it starts at.' },
      to: { ...UNIT, description: 'Where no id is given: the unit it goes to.' },
      type: LINE_TYPE,
      label: { type: 'string', description: 'Its label; "" takes it away.' },
      turned: { type: 'boolean', description: 'true turns it round.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      /* type is what it becomes, not which of the lines between two units it is */
      const at = lineNamed(doc, { ...args, type: undefined });
      const line = doc.lines[at];
      const said: string[] = [];
      const type = lineTypeArg(args);
      if (type && type !== line.type) {
        line.type = type;
        said.push(`it is a ${LINE_TYPES[type].label.toLowerCase()}`);
      }
      if (args.label !== undefined && args.label !== null) {
        if (typeof args.label !== 'string') {
          throw new Error('label is a text; "" takes it away.');
        }
        if (args.label.trim()) {
          line.label = args.label.trim();
        } else {
          delete line.label;
        }
        said.push(args.label.trim() ? `its label is "${args.label.trim()}"` : 'its label taken away');
      }
      if (booleanArg(args, 'turned')) {
        turnLine(doc, at);
        said.push(`turned: it goes from "${nameOf(doc, line.from)}" to "${nameOf(doc, line.to)}"`);
      }
      if (!said.length) {
        throw new Error('Say what to change: type, label, or turned.');
      }
      return { document: doc, said: `Changed line ${line.id}: ${said.join(', ')}.`, label: 'Change line' };
    },
  ),
  agentFunction<Doc>(
    'remove_line',
    'Takes a line away; its two units stay.',
    {
      line: { type: 'string', description: 'A line, by its id.' },
      from: { ...UNIT, description: 'Where no id is given: the unit it starts at.' },
      to: { ...UNIT, description: 'Where no id is given: the unit it goes to.' },
      type: { ...LINE_TYPE, description: 'Where no id is given and several lines join the two: its type.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const at = lineNamed(doc, args);
      const [line] = doc.lines.splice(at, 1);
      return {
        document: doc,
        said: `The line from "${nameOf(doc, line.from)}" to "${nameOf(doc, line.to)}" is gone.`,
        label: 'Remove line',
      };
    },
  ),
];

const isDocument = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Doc).units) &&
  Array.isArray((value as Doc).lines);

export const agent: AgentForm<Doc> = {
  name: 'organization_structure',
  about:
    'An organization structure is an org chart: units, each under the unit it belongs to, so that together they make one hierarchy or several. A unit is of the structure (organization, division, department, team), of the people (position, person) or logical (function, committee, project), which groups people and units across the structure. Beside the hierarchy, lines join units: a dotted line of reporting, a membership of a logical unit, or working together. The chart lays itself out; there are no places to set. Read a chart before you change it. Name a unit by its id where you can.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { units: [], lines: [] };
    if (!isDocument(doc)) {
      throw new Error('An organization structure has units and the lines between them.');
    }
    return doc as Doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
