/* What the agent can change in a causal loop diagram. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  HEIGHT,
  WIDTH,
  copyOf,
  cycleNamed,
  fn,
  freePlace,
  idOf,
  loopAt,
  newId,
  number,
  signOf,
  text,
  variableAt,
} from './describe';
import { cycleName, typeOfCycle } from '../../client/loops';
import { leading, nth, present } from '../../../../../../core/platform/present';
import { pressureOf, setImpact, setInspection, setPressure } from '../../client/scenarios/scenario-edits';
import type { Inspection } from '../../document';
import { IMPACTS, INSPECT_LABELS, impactText, selectedScenario } from '../../client/scenarios/scenarios';

const VARIABLE = { type: 'string', description: 'The name of a variable, or its id where two have one name.' } as const;

/* the functions that change the diagram */
export const changing: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_variable',
    'Adds a variable. Without x and y it is put where nothing is yet, near the others.',
    {
      name: { type: 'string', description: 'What the variable is called: a quantity that can go up or down.' },
      x: { type: 'number', description: 'Where its top left corner goes, across.' },
      y: { type: 'number', description: 'Where its top left corner goes, down.' },
    },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const name = text(args, 'name');
      const [x, y] = [number(args, 'x'), number(args, 'y')];
      const place = x === undefined || y === undefined ? freePlace(doc, name) : { x, y };
      doc.variables.push({ id: newId(), name, x: place.x, y: place.y });
      return { document: doc, said: `Added "${name}" at x ${place.x}, y ${place.y}.`, label: `Add ${name}` };
    },
  ),
  fn(
    'rename_variable',
    'Renames a variable.',
    { variable: VARIABLE, name: { type: 'string', description: 'Its new name.' } },
    ['variable', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const variable = nth(doc.variables, variableAt(doc, text(args, 'variable')));
      const [was, name] = [variable.name, text(args, 'name')];
      variable.name = name;
      return { document: doc, said: `Renamed "${was}" to "${name}".`, label: `Rename ${was}` };
    },
  ),
  fn(
    'move_variable',
    'Moves a variable to a place: its top left corner.',
    { variable: VARIABLE, x: { type: 'number', description: 'Across.' }, y: { type: 'number', description: 'Down.' } },
    ['variable', 'x', 'y'],
    (before, args) => {
      const doc = copyOf(before);
      const variable = nth(doc.variables, variableAt(doc, text(args, 'variable')));
      const [x, y] = [number(args, 'x'), number(args, 'y')];
      if (x === undefined || y === undefined) {
        throw new Error('x and y are numbers.');
      }
      [variable.x, variable.y] = [x, y];
      return { document: doc, said: `Moved "${variable.name}" to x ${x}, y ${y}.`, label: `Move ${variable.name}` };
    },
  ),
  fn(
    'remove_variable',
    'Takes a variable away, with every arrow from or to it.',
    { variable: VARIABLE },
    ['variable'],
    (before, args) => {
      const doc = copyOf(before);
      const at = variableAt(doc, text(args, 'variable'));
      const [name] = doc.variables.splice(at, 1).map(variable => variable.name);
      const arrows = doc.links.filter(link => link.from === at || link.to === at).length;
      doc.links = doc.links
        .filter(link => link.from !== at && link.to !== at)
        .map(link => ({ ...link, from: link.from - (link.from > at ? 1 : 0), to: link.to - (link.to > at ? 1 : 0) }));
      return {
        document: doc,
        said: `Took "${name}" away${arrows ? `, with ${arrows} arrow${arrows === 1 ? '' : 's'}` : ''}.`,
        label: `Remove ${name}`,
      };
    },
  ),
  fn(
    'set_arrow',
    'Draws the arrow from one variable to another, or changes the one that is there: what the first does to the second.',
    {
      from: VARIABLE,
      to: VARIABLE,
      sign: {
        type: 'string',
        enum: ['+', '-'],
        description: '+ when more of from makes more of to; - when it makes less.',
      },
      delay: { type: 'boolean', description: 'Whether the effect comes late.' },
      flipped: {
        type: 'boolean',
        description: 'Whether the arrow bends to its right, as the canvas draws it flipped.',
      },
    },
    ['from', 'to', 'sign'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [variableAt(doc, text(args, 'from')), variableAt(doc, text(args, 'to'))];
      if (from === to) {
        throw new Error('A variable leads to itself by no arrow.');
      }
      const sign = signOf(args);
      const delay = args.delay === true ? true : undefined;
      const flipped = args.flipped === true ? true : undefined;
      const found = doc.links.find(link => link.from === from && link.to === to);
      if (found) {
        found.sign = sign;
        if (args.delay !== undefined) {
          found.delay = delay;
        }
        if (args.flipped !== undefined) {
          found.flipped = flipped;
        }
      } else {
        doc.links.push({ from, to, sign, ...(delay ? { delay } : {}), ...(flipped ? { flipped } : {}) });
      }
      const words = `"${nth(doc.variables, from).name}" → "${nth(doc.variables, to).name}" (${sign})${delay ? ' with a delay' : ''}${flipped ? ', curve flipped' : ''}`;
      return {
        document: doc,
        said: `${found ? 'Changed' : 'Drew'} the arrow ${words}.`,
        label: `${found ? 'Change' : 'Draw'} arrow ${nth(doc.variables, from).name} → ${nth(doc.variables, to).name}`,
      };
    },
  ),
  fn(
    'remove_arrow',
    'Takes the arrow from one variable to another away.',
    { from: VARIABLE, to: VARIABLE },
    ['from', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [variableAt(doc, text(args, 'from')), variableAt(doc, text(args, 'to'))];
      const at = doc.links.findIndex(link => link.from === from && link.to === to);
      const words = `"${nth(doc.variables, from).name}" → "${nth(doc.variables, to).name}"`;
      if (at < 0) {
        throw new Error(`No arrow leads ${words}.`);
      }
      doc.links.splice(at, 1);
      return { document: doc, said: `Took the arrow ${words} away.`, label: `Remove arrow ${words}` };
    },
  ),
  fn(
    'mark_loop',
    'Marks a loop on the diagram: the variables it runs through, in the order the arrows run. Its type is worked out from the arrows where none is given; its mark is put in the middle of its variables.',
    {
      name: { type: 'string', description: 'What the loop is called, such as "Growth" or "Limits to growth".' },
      variables: {
        type: 'array',
        items: { type: 'string' },
        minItems: 2,
        description: 'Its variables in the order the arrows run.',
      },
      type: { type: 'string', enum: ['R', 'B'], description: 'R reinforcing, B balancing.' },
    },
    ['name', 'variables'],
    (before, args) => {
      const doc = copyOf(before);
      const name = text(args, 'name');
      const places = cycleNamed(doc, args.variables);
      const type = args.type === 'R' || args.type === 'B' ? args.type : typeOfCycle(doc, places);
      const x = Math.round(
        places.reduce((sum, at) => sum + nth(doc.variables, at).x + WIDTH(nth(doc.variables, at).name) / 2, 0) /
          places.length,
      );
      const y = Math.round(places.reduce((sum, at) => sum + nth(doc.variables, at).y + HEIGHT / 2, 0) / places.length);
      const members = places.map(at => idOf(nth(doc.variables, at)));
      doc.loops.push({ id: newId(), name, type, x, y, members });
      const worked = typeOfCycle(doc, places);
      return {
        document: doc,
        said: `Marked ${type} "${name}": ${cycleName(doc, places)}.${worked !== type ? ` Its arrows make it ${worked === 'R' ? 'reinforcing' : 'balancing'}, though.` : ''}`,
        label: `Mark loop ${name}`,
      };
    },
  ),
  fn(
    'change_loop',
    'Renames a loop, says its type, says which cycle it is (the variables it runs through), or moves its mark: where the diagram places it, across and down.',
    {
      loop: { type: 'string', description: 'The name of a loop, or its id.' },
      name: { type: 'string', description: 'Its new name.' },
      type: { type: 'string', enum: ['R', 'B'], description: 'R reinforcing, B balancing.' },
      variables: {
        type: 'array',
        items: { type: 'string' },
        description: 'The variables it runs through, in the order the arrows run; an empty list says no cycle.',
      },
      x: { type: 'number', description: 'Where its mark goes, across; it goes with y.' },
      y: { type: 'number', description: 'Where its mark goes, down; it goes with x.' },
    },
    ['loop'],
    (before, args) => {
      const doc = copyOf(before);
      const loop = nth(doc.loops, loopAt(doc, text(args, 'loop')));
      const was = loop.name;
      const name = text(args, 'name', true);
      if (name) {
        loop.name = name;
      }
      if (args.type === 'R' || args.type === 'B') {
        loop.type = args.type;
      }
      const recycled = Array.isArray(args.variables);
      if (recycled) {
        const places = (args.variables as unknown[]).length ? cycleNamed(doc, args.variables) : [];
        if (places.length) {
          loop.members = places.map(at => idOf(nth(doc.variables, at)));
        } else {
          delete loop.members;
        }
      }
      const [x, y] = [number(args, 'x'), number(args, 'y')];
      const moved = x !== undefined || y !== undefined;
      if (moved && (x === undefined || y === undefined)) {
        throw new Error('x and y go together, as numbers.');
      }
      if (moved) {
        [loop.x, loop.y] = [present(x, 'x'), present(y, 'y')];
      }
      return {
        document: doc,
        said: `Loop "${was}" is now ${loop.type} "${loop.name}"${recycled ? (loop.members ? `, running through ${loop.members.length} variables` : ', saying no cycle') : ''}${moved ? `, its mark at x ${x}, y ${y}` : ''}.`,
        label: `Change loop ${was}`,
      };
    },
  ),
  fn(
    'remove_loop',
    'Takes the mark of a loop away; its variables and arrows stay.',
    { loop: { type: 'string', description: 'The name of a loop, or its id.' } },
    ['loop'],
    (before, args) => {
      const doc = copyOf(before);
      const [loop] = leading(doc.loops.splice(loopAt(doc, text(args, 'loop')), 1), 1);
      return { document: doc, said: `Took the mark of loop "${loop.name}" away.`, label: `Remove loop ${loop.name}` };
    },
  ),
  fn(
    'set_inspection',
    'Says what is better for a variable, which its visualization colours it by in the Inspection heatmap: "neutral" (nothing in particular, shown in blue), "full" (more of it is better), "empty" (less of it is better) or "middle" (a middle value is better). "neutral" takes the saying away.',
    {
      variable: VARIABLE,
      inspection: {
        type: 'string',
        enum: ['neutral', 'full', 'empty', 'middle'],
        description: 'What is better for the variable.',
      },
    },
    ['variable', 'inspection'],
    (before, args) => {
      const doc = copyOf(before);
      const at = variableAt(doc, text(args, 'variable'));
      const inspection = args.inspection;
      if (inspection !== 'neutral' && inspection !== 'full' && inspection !== 'empty' && inspection !== 'middle') {
        throw new Error('inspection is "neutral", "full", "empty" or "middle".');
      }
      setInspection(doc, at, inspection);
      const variable = nth(doc.variables, at).name;
      return {
        document: doc,
        said:
          inspection === 'neutral'
            ? `Took the Inspection of "${variable}" away: it says nothing, and is neutral.`
            : `"${variable}" now says ${INSPECT_LABELS[inspection as Inspection].toLowerCase()}.`,
        label: `Inspect ${variable}`,
      };
    },
  ),
  fn(
    'set_pressure',
    "Sets the external pressure of a variable: the value it starts with in the visualization, from 0 to 1. It is the value of the variables that originate, those only with arrows out. Where a scenario is selected, it overwrites the diagram's own value in that scenario; where None is selected, the diagram's own value is what it is.",
    {
      variable: VARIABLE,
      pressure: { type: 'number', minimum: 0, maximum: 1, description: 'From 0 to 1; it is kept to steps of 0.05.' },
    },
    ['variable', 'pressure'],
    (before, args) => {
      const doc = copyOf(before);
      const at = variableAt(doc, text(args, 'variable'));
      const pressure = args.pressure;
      if (typeof pressure !== 'number' || !Number.isFinite(pressure) || pressure < 0 || pressure > 1) {
        throw new Error('pressure is a number from 0 to 1.');
      }
      const scenario = selectedScenario(doc);
      setPressure(doc, at, pressure);
      return {
        document: doc,
        said: `Set the pressure of "${nth(doc.variables, at).name}" to ${pressureOf(doc, at)}${scenario ? `, in scenario "${scenario.name}"` : ''}.`,
        label: `Pressurize ${nth(doc.variables, at).name}`,
      };
    },
  ),
  fn(
    'set_impact',
    "Sets the factor a variable's outgoing influence is multiplied with in the scenario that is selected: one of -10, -5, -3, -2, 1, 2, 3, 5, 10, where 1 leaves it as it is and a negative flips what it does. A scenario must be selected first; where None is selected there is no scenario to overwrite.",
    {
      variable: VARIABLE,
      impact: {
        type: 'number',
        minimum: -10,
        maximum: 10,
        description: 'One of -10, -5, -3, -2, 1, 2, 3, 5, 10.',
      },
    },
    ['variable', 'impact'],
    (before, args) => {
      const doc = copyOf(before);
      const scenario = selectedScenario(doc);
      if (!scenario) {
        throw new Error('No scenario is selected: select one first, for an impact is an overwrite of a scenario.');
      }
      const at = variableAt(doc, text(args, 'variable'));
      const impact = args.impact;
      if (typeof impact !== 'number' || !(IMPACTS as readonly number[]).includes(impact)) {
        throw new Error(`impact is one of ${IMPACTS.join(', ')}.`);
      }
      setImpact(doc, at, impact);
      return {
        document: doc,
        said: `Set the impact of "${nth(doc.variables, at).name}" in "${scenario.name}" to ${impactText(impact)}.`,
        label: `Impact ${nth(doc.variables, at).name} ${impactText(impact)}`,
      };
    },
  ),
];
