/* What the agent can do with an organization structure. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Args,
  DETAILS,
  type Doc,
  LINE_TYPE,
  TYPE,
  UNIT,
  booleanArg,
  lineNamed,
  lineTypeArg,
  nameOf,
  placeAmong,
  setDetails,
  typeArg,
  unitNamed,
} from './describe';
import {
  MOST_IMPORTED,
  agentFunction,
  copyOf,
  importEach,
  numberArg,
  refusedSaid,
  textArg,
} from '../../../../../../core/platform/service/agent-kit';
import { leading, nth, present } from '../../../../../../core/platform/present';
import {
  LINE_TYPES,
  UNIT_TYPES,
  addUnit,
  childrenOf,
  moveUnder,
  removeUnit,
  under,
  unitOf,
  whyNotUnder,
} from '../../client/operations';
import { addLine, turnLine, whyNotLine } from '../../client/folds-lines-and-findings';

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
      const parent = parentName ? nth(doc.units, unitNamed(doc, parentName)).id : undefined;
      const place = numberArg(args, 'place', true);
      let at = Number(addUnit(doc, type, parent, name).slice(2));
      const said = setDetails(doc, at, args);
      if (place !== undefined) {
        at = placeAmong(doc, at, place);
      }
      const unit = nth(doc.units, at);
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
        made.set(place, nth(doc.units, at).id);
        if (key) {
          keys.set(key, nth(doc.units, at).id);
        }
      });
      const refused = [...refusedUnits];
      /* what each belongs to, once every unit of the list is there, so that one may name a unit later in the list */
      for (const [place, id] of made) {
        const named = textArg(nth(args.units as Args[], place - 1), 'under', true);
        if (!named) {
          continue;
        }
        try {
          const parent = keys.get(named) ?? nth(doc.units, unitNamed(doc, named)).id;
          const at = unitOf(doc, id);
          const why = whyNotUnder(doc, at, unitOf(doc, parent));
          if (why) {
            throw new Error(why);
          }
          nth(doc.units, at).parent = parent;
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
      const unit = nth(doc.units, at);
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
      const name = nth(doc.units, at).name;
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
            : `it is under "${nameOf(doc, present(nth(doc.units, at).parent, 'doc.units[at].parent'))}"`,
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
      const unit = nth(doc.units, at);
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
      const why = whyNotLine(doc, nth(doc.units, from).id, nth(doc.units, to).id, type);
      if (why) {
        throw new Error(why);
      }
      const made = nth(doc.lines, Number(addLine(doc, from, to, type, textArg(args, 'label', true)).slice(2)));
      return {
        document: doc,
        said: `"${nth(doc.units, from).name}" ${LINE_TYPES[type].says} "${nth(doc.units, to).name}" now (line ${made.id}).`,
        label: `${LINE_TYPES[type].label}: ${nth(doc.units, from).name} to ${nth(doc.units, to).name}`,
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
      const line = nth(doc.lines, at);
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
      const [line] = leading(doc.lines.splice(at, 1), 1);
      return {
        document: doc,
        said: `The line from "${nameOf(doc, line.from)}" to "${nameOf(doc, line.to)}" is gone.`,
        label: 'Remove line',
      };
    },
  ),
];
