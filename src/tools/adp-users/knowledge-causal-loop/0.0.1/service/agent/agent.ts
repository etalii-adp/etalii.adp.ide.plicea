/* What the causal loop diagram offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the diagram
   in words, with the cycles its arrows make and what is wrong with it, and the functions that add, change and take
   away its variables, arrows and loops. A variable is named by its name, or by its id where two have one name. A
   variable that is added without a place is put where nothing is yet, near the others. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import type { CausalLoopDocument, CausalVariable, Inspection } from '../../document';
import { cycleKey, cycleName, cyclesOf, findingsOf, idsOfCycle, loopState, typeOfCycle } from '../../client/loops';
import {
  addScenario,
  changeInScenario,
  deltasOf,
  deltaText,
  effectiveOf,
  IMPACTS,
  newLoopsId,
  impactText,
  INSPECT_LABELS,
  inspectionOf,
  originating,
  pressureOf,
  removeScenario,
  renameScenario,
  selectScenario,
  selectedScenario,
  setImpact,
  setInspection,
  setPressure,
} from '../../client/scenarios';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = CausalLoopDocument;

/* a new id of a variable, a loop or a scenario, as the tool gives one */
const newId = newLoopsId;

/* a copy of a document, which a function changes and answers */
const copyOf = (doc: Doc): Doc => JSON.parse(JSON.stringify(doc)) as Doc;

const text = (args: Readonly<Record<string, unknown>>, name: string, optional = false): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (optional && (value === undefined || value === null || value === '')) {
    return '';
  }
  throw new Error(`${name} is a text that is not empty.`);
};
const number = (args: Readonly<Record<string, unknown>>, name: string): number | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }
  throw new Error(`${name} is a number.`);
};
const signOf = (args: Readonly<Record<string, unknown>>): '+' | '-' => {
  const value = args.sign;
  if (value === '+' || value === 'plus' || value === 'same') {
    return '+';
  }
  if (value === '-' || value === 'minus' || value === 'opposite') {
    return '-';
  }
  throw new Error('sign is "+" (raises what it leads to) or "-" (lowers it).');
};

/* the place of a variable, by its id or its name (case aside); refused where none or two have it */
function variableAt(doc: Doc, named: string): number {
  const byId = doc.variables.findIndex(variable => variable.id === named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = doc.variables.flatMap((variable, at) => (variable.name.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return found[0];
  }
  if (found.length > 1) {
    throw new Error(`${found.length} variables are called "${named}": name one by its id.`);
  }
  throw new Error(`No variable is called "${named}". The variables are: ${namesOf(doc) || 'none yet'}.`);
}
function loopAt(doc: Doc, named: string): number {
  const byId = doc.loops.findIndex(loop => loop.id === named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = doc.loops.flatMap((loop, at) => (loop.name.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return found[0];
  }
  if (found.length > 1) {
    throw new Error(`${found.length} loops are called "${named}": name one by its id.`);
  }
  throw new Error(
    `No loop is called "${named}". The loops are: ${doc.loops.map(loop => `"${loop.name}"`).join(', ') || 'none yet'}.`,
  );
}
/* the place of a scenario, by its id or its name (case aside); refused where none or two have it */
function scenarioAt(doc: Doc, named: string): number {
  const scenarios = doc.scenarios ?? [];
  const byId = scenarios.findIndex(one => one.id === named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = scenarios.flatMap((one, at) => (one.name.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return found[0];
  }
  if (found.length > 1) {
    throw new Error(`${found.length} scenarios are called "${named}": name one by its id.`);
  }
  throw new Error(
    `No scenario is called "${named}". The scenarios are: ${scenarios.map(one => `"${one.name}"`).join(', ') || 'none yet'}.`,
  );
}
/* the places of the variables a loop runs through, named in the order the arrows run; refused where they are fewer
   than two or an arrow between two of them is missing */
function cycleNamed(doc: Doc, given: unknown): number[] {
  const named = Array.isArray(given) ? given.filter((one): one is string => typeof one === 'string') : [];
  if (named.length < 2) {
    throw new Error('A loop runs through two variables at least.');
  }
  const places = named.map(one => variableAt(doc, one));
  const missing = places.flatMap((from, i) => {
    const to = places[(i + 1) % places.length];
    return doc.links.some(link => link.from === from && link.to === to)
      ? []
      : [`"${doc.variables[from].name}" → "${doc.variables[to].name}"`];
  });
  if (missing.length) {
    throw new Error(
      `No arrow leads ${missing.join(', ')}: draw it first, or name the variables in the order the arrows run.`,
    );
  }
  return places;
}
const namesOf = (doc: Doc): string => doc.variables.map(variable => `"${variable.name}"`).join(', ');
const idOf = (variable: CausalVariable): string => (variable.id ??= newId());

/* how much room a variable takes, roughly, as the canvas draws it */
const WIDTH = (name: string): number => Math.max(90, name.length * 8 + 28);
const HEIGHT = 30;
/* A free place for a new variable: the first place on a widening ring around the middle of the diagram where it
   would touch no variable and no loop's mark. */
function freePlace(doc: Doc, name: string): { x: number; y: number } {
  const boxes = [
    ...doc.variables.map(variable => ({ x: variable.x, y: variable.y, w: WIDTH(variable.name), h: HEIGHT })),
    ...doc.loops.map(loop => ({ x: loop.x - 42, y: loop.y - 18, w: 84, h: 54 })),
  ];
  if (!boxes.length) {
    return { x: 0, y: 0 };
  }
  const middle = {
    x: boxes.reduce((sum, box) => sum + box.x, 0) / boxes.length,
    y: boxes.reduce((sum, box) => sum + box.y, 0) / boxes.length,
  };
  const w = WIDTH(name);
  const free = (x: number, y: number): boolean =>
    boxes.every(
      box => x + w + 40 < box.x || box.x + box.w + 40 < x || y + HEIGHT + 40 < box.y || box.y + box.h + 40 < y,
    );
  for (let ring = 1; ring < 40; ring++) {
    const steps = ring * 8;
    for (let step = 0; step < steps; step++) {
      const angle = (2 * Math.PI * step) / steps;
      const x = Math.round(middle.x + Math.cos(angle) * ring * 90);
      const y = Math.round(middle.y + Math.sin(angle) * ring * 60);
      if (free(x, y)) {
        return { x, y };
      }
    }
  }
  return { x: Math.round(middle.x), y: Math.max(...boxes.map(box => box.y + box.h)) + 80 };
}

/* the diagram in words: as the selected scenario has it, and what each scenario changes of it */
export function describe(raw: Doc): string {
  const doc = effectiveOf(raw);
  const name = (at: number): string => `"${doc.variables[at]?.name ?? '?'}"`;
  const lines: string[] = [];
  lines.push(`Variables (${doc.variables.length}), each at its top left corner:`);
  for (const variable of doc.variables) {
    const inspect = inspectionOf(variable);
    lines.push(
      `- "${variable.name}"${variable.id ? ` (id ${variable.id})` : ''} at x ${variable.x}, y ${variable.y}` +
        (inspect === 'neutral' ? '' : `, what is better for it: ${INSPECT_LABELS[inspect].toLowerCase()}`),
    );
  }
  lines.push('', `Arrows (${doc.links.length}); + raises what it leads to, - lowers it:`);
  for (const link of doc.links) {
    lines.push(
      `- ${name(link.from)} → ${name(link.to)} (${link.sign})${link.delay ? ', with a delay' : ''}${link.flipped ? ', curve flipped' : ''}`,
    );
  }
  lines.push('', `Loops marked on the diagram (${doc.loops.length}); R reinforcing, B balancing:`);
  const marked = new Set<string>();
  doc.loops.forEach((loop, at) => {
    const state = loopState(doc, at);
    if (loop.members) {
      marked.add(cycleKey(loop.members));
    }
    const runs = state.places ? `: ${cycleName(doc, state.places)}` : loop.members?.length ? '' : ': says no cycle';
    lines.push(`- ${loop.type} "${loop.name}"${loop.id ? ` (id ${loop.id})` : ''}${runs}`);
  });
  const unmarked = cyclesOf(doc).filter(cycle => {
    const ids = idsOfCycle(doc, cycle);
    return !ids || !marked.has(cycleKey(ids));
  });
  lines.push(
    '',
    `Cycles of the arrows that no loop marks (${unmarked.length}), which the visualization does not show:`,
  );
  for (const cycle of unmarked) {
    lines.push(`- ${typeOfCycle(doc, cycle)}: ${cycleName(doc, cycle)}`);
  }
  /* the external pressures: the values the originating variables — those only with arrows out — start with, as they
     are now: where a scenario is selected, its overwrite of them */
  const origins = originating(doc);
  lines.push(
    '',
    `External pressures (${origins.length}); the variables that originate, and the values they start with (0 to 1):`,
  );
  if (origins.length) {
    for (const at of origins) {
      lines.push(`- "${doc.variables[at].name}": ${pressureOf(doc, at)}`);
    }
  } else {
    lines.push('- none: every variable is moved by the diagram');
  }
  /* the scenarios, and the one that is selected: what the diagram above is, and what a change changes */
  const scenarios = raw.scenarios ?? [];
  const selected = selectedScenario(raw);
  lines.push(
    '',
    `Scenarios (${scenarios.length}); ${selected ? `"${selected.name}" is selected: the diagram above is as it has it, and a change is kept as one of it` : 'None is selected: the diagram above is the diagram itself, and a change changes it'}:`,
  );
  for (const scenario of scenarios) {
    const deltas = deltasOf(raw, scenario).map(delta => `"${delta.of}" ${deltaText(delta)}`);
    lines.push(
      `- "${scenario.name}"${scenario.id ? ` (id ${scenario.id})` : ''}${scenario === selected ? ' (selected)' : ''}${deltas.length ? `: ${deltas.join('; ')}` : ': changes nothing'}`,
    );
  }
  const findings = findingsOf(doc);
  lines.push('', `What is wrong (${findings.length}):`);
  for (const finding of findings) {
    lines.push(`- ${finding.severity}: ${finding.message}`);
  }
  return lines.join('\n');
}

const fn = (
  name: string,
  description: string,
  properties: AgentFunction<Doc>['parameters']['properties'],
  required: string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({ name, description, parameters: { type: 'object', properties, required }, run });

/* A function that changes the diagram changes it as the selected scenario has it, and what it changed is kept as a
   change of that scenario, as the Properties do; where None is selected it changes the diagram itself. */
const inScenario = (one: AgentFunction<Doc>): AgentFunction<Doc> => ({
  ...one,
  run: (before, args) => {
    const doc = copyOf(before);
    let told: ReturnType<AgentFunction<Doc>['run']> | undefined;
    changeInScenario(doc, shown => {
      told = one.run(shown, args);
      const changed = told.document;
      if (!changed) {
        return;
      }
      shown.variables = changed.variables;
      shown.links = changed.links;
      shown.loops = changed.loops;
    });
    return { ...present(told, 'told'), document: doc };
  },
});

const VARIABLE = { type: 'string', description: 'The name of a variable, or its id where two have one name.' } as const;

/* the functions that change the diagram */
const changing: ReadonlyArray<AgentFunction<Doc>> = [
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
      const variable = doc.variables[variableAt(doc, text(args, 'variable'))];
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
      const variable = doc.variables[variableAt(doc, text(args, 'variable'))];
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
      const words = `"${doc.variables[from].name}" → "${doc.variables[to].name}" (${sign})${delay ? ' with a delay' : ''}${flipped ? ', curve flipped' : ''}`;
      return {
        document: doc,
        said: `${found ? 'Changed' : 'Drew'} the arrow ${words}.`,
        label: `${found ? 'Change' : 'Draw'} arrow ${doc.variables[from].name} → ${doc.variables[to].name}`,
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
      const words = `"${doc.variables[from].name}" → "${doc.variables[to].name}"`;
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
        places.reduce((sum, at) => sum + doc.variables[at].x + WIDTH(doc.variables[at].name) / 2, 0) / places.length,
      );
      const y = Math.round(places.reduce((sum, at) => sum + doc.variables[at].y + HEIGHT / 2, 0) / places.length);
      const members = places.map(at => idOf(doc.variables[at]));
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
      const loop = doc.loops[loopAt(doc, text(args, 'loop'))];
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
          loop.members = places.map(at => idOf(doc.variables[at]));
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
      const [loop] = doc.loops.splice(loopAt(doc, text(args, 'loop')), 1);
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
      setInspection(doc, at, inspection as Inspection);
      const variable = doc.variables[at].name;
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
        said: `Set the pressure of "${doc.variables[at].name}" to ${pressureOf(doc, at)}${scenario ? `, in scenario "${scenario.name}"` : ''}.`,
        label: `Pressurize ${doc.variables[at].name}`,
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
        said: `Set the impact of "${doc.variables[at].name}" in "${scenario.name}" to ${impactText(impact)}.`,
        label: `Impact ${doc.variables[at].name} ${impactText(impact)}`,
      };
    },
  ),
];

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  ...changing.map(inScenario),
  fn(
    'add_scenario',
    'Adds a scenario of the diagram: overwrites of the values its variables hold of themselves, which the pressures and impacts of its variables overwrite. A name a scenario already has gets a number behind it. Select it to change what it overwrites.',
    { name: { type: 'string', description: 'What the scenario is called; "New scenario" where none is given.' } },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const name = text(args, 'name', true) || 'New scenario';
      addScenario(doc, name);
      const added = present(doc.scenarios?.at(-1), 'doc.scenarios?.at(-1)');
      return {
        document: doc,
        said: `Added scenario "${added.name}". Select it to change what its overwrites say.`,
        label: `Add scenario ${added.name}`,
      };
    },
  ),
  fn(
    'rename_scenario',
    'Renames a scenario; a name another scenario has gets a number behind it.',
    {
      scenario: { type: 'string', description: 'The name of a scenario, or its id.' },
      name: { type: 'string', description: 'Its new name.' },
    },
    ['scenario', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const at = scenarioAt(doc, text(args, 'scenario'));
      const scenario = present(doc.scenarios, 'doc.scenarios')[at];
      const id = (scenario.id ??= newId());
      const was = scenario.name;
      renameScenario(doc, id, text(args, 'name'));
      return {
        document: doc,
        said: `Renamed scenario "${was}" to "${doc.scenarios?.find(one => one.id === id)?.name ?? was}".`,
        label: `Rename scenario ${was}`,
      };
    },
  ),
  fn(
    'remove_scenario',
    'Takes a scenario away, with its overwrites; where it was the one that is selected, None is selected.',
    { scenario: { type: 'string', description: 'The name of a scenario, or its id.' } },
    ['scenario'],
    (before, args) => {
      const doc = copyOf(before);
      const at = scenarioAt(doc, text(args, 'scenario'));
      const scenario = present(doc.scenarios, 'doc.scenarios')[at];
      const id = (scenario.id ??= newId());
      removeScenario(doc, id);
      return {
        document: doc,
        said: `Took scenario "${scenario.name}" away.`,
        label: `Remove scenario ${scenario.name}`,
      };
    },
  ),
  fn(
    'select_scenario',
    'Selects the scenario that is selected: what the visualization shows, and what the pressures and impacts of its variables overwrite. "none" selects None, where the diagram\'s own values are what they are.',
    {
      scenario: {
        type: 'string',
        description: 'The name or id of a scenario, or "none" for None.',
      },
    },
    ['scenario'],
    (before, args) => {
      const doc = copyOf(before);
      const named = text(args, 'scenario');
      if (named.toLowerCase() === 'none') {
        selectScenario(doc, '');
        return {
          document: doc,
          said: "Selected None: the diagram's own values are what they are.",
          label: 'Select None',
        };
      }
      const at = scenarioAt(doc, named);
      const scenario = present(doc.scenarios, 'doc.scenarios')[at];
      selectScenario(doc, (scenario.id ??= newId()));
      return {
        document: doc,
        said: `Selected scenario "${scenario.name}": what its overwrites say is what the visualization shows.`,
        label: `Select scenario ${scenario.name}`,
      };
    },
  ),
];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as Doc).variables) &&
  Array.isArray((value as Doc).links) &&
  Array.isArray((value as Doc).loops);

export const agent: AgentForm<Doc> = {
  name: 'causal_loop',
  about:
    "A causal loop diagram shows what drives what: variables (quantities that go up or down), arrows between them that raise (+) or lower (-) what they lead to, sometimes late (a delay), and the loops the arrows make: reinforcing (R, an even count of - arrows) or balancing (B, an odd count). Read a diagram before you change it. Place new variables so the diagram stays readable: they are about 30 high and 90 to 250 wide, and look best 150 to 250 apart. A variable may say what is better for it (an Inspection: neutral, full, empty or middle), which its visualization colours it by. The variables that originate (only arrows out) carry an external pressure: the value they start with, from 0 to 1. Scenarios overwrite those pressures and the factor a variable's outgoing influence is multiplied with (its impact); the scenario that is selected is what the visualization shows, and where None is selected the diagram's own values are what they are. The visualization shows only the loops marked on the diagram that say which cycle they are; a cycle of the arrows that no loop marks is not shown there, so mark a loop on a cycle to show it.",
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { variables: [], links: [], loops: [] };
    if (!isDocument(doc)) {
      throw new Error('A causal loop diagram has variables, links and loops.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
