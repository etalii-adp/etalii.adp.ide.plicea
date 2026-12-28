/* What the agent is told of a causal loop diagram, and how it names a variable and a loop. */
import type { CausalLoopDocument, CausalVariable } from '../../document';
import {
  INSPECT_LABELS,
  effectiveOf,
  newLoopsId,
  originating,
  selectedScenario,
} from '../../format/scenarios/scenarios';
import { inspectionOf, pressureOf } from '../../format/scenarios/scenario-edits';
import { cycleKey, cycleName, cyclesOf, findingsOf, idsOfCycle, loopState, typeOfCycle } from '../../format/loops';
import { changeInScenario, deltaText, deltasOf } from '../../format/scenarios/scenario-deltas';
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { nth, present } from '../../../../../../core/platform/present';

export type Doc = CausalLoopDocument;

/* a new id of a variable, a loop or a scenario, as the tool gives one */
export const newId = newLoopsId;

/* a copy of a document, which a function changes and answers */
export const copyOf = (doc: Doc): Doc => JSON.parse(JSON.stringify(doc)) as Doc;

export const text = (args: Readonly<Record<string, unknown>>, name: string, optional = false): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (optional && (value === undefined || value === null || value === '')) {
    return '';
  }
  throw new Error(`${name} is a text that is not empty.`);
};
export const number = (args: Readonly<Record<string, unknown>>, name: string): number | undefined => {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }
  throw new Error(`${name} is a number.`);
};
export const signOf = (args: Readonly<Record<string, unknown>>): '+' | '-' => {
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
export function variableAt(doc: Doc, named: string): number {
  const byId = doc.variables.findIndex(variable => variable.id === named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = doc.variables.flatMap((variable, at) => (variable.name.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return nth(found, 0);
  }
  if (found.length > 1) {
    throw new Error(`${found.length} variables are called "${named}": name one by its id.`);
  }
  throw new Error(`No variable is called "${named}". The variables are: ${namesOf(doc) || 'none yet'}.`);
}
/* The loop an argument of the agent names. */
export function loopAt(doc: Doc, named: string): number {
  const byId = doc.loops.findIndex(loop => loop.id === named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = doc.loops.flatMap((loop, at) => (loop.name.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return nth(found, 0);
  }
  if (found.length > 1) {
    throw new Error(`${found.length} loops are called "${named}": name one by its id.`);
  }
  throw new Error(
    `No loop is called "${named}". The loops are: ${doc.loops.map(loop => `"${loop.name}"`).join(', ') || 'none yet'}.`,
  );
}
/* the place of a scenario, by its id or its name (case aside); refused where none or two have it */
export function scenarioAt(doc: Doc, named: string): number {
  const scenarios = doc.scenarios ?? [];
  const byId = scenarios.findIndex(one => one.id === named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = scenarios.flatMap((one, at) => (one.name.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return nth(found, 0);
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
export function cycleNamed(doc: Doc, given: unknown): number[] {
  const named = Array.isArray(given) ? given.filter((one): one is string => typeof one === 'string') : [];
  if (named.length < 2) {
    throw new Error('A loop runs through two variables at least.');
  }
  const places = named.map(one => variableAt(doc, one));
  const missing = places.flatMap((from, i) => {
    const to = nth(places, (i + 1) % places.length);
    return doc.links.some(link => link.from === from && link.to === to)
      ? []
      : [`"${nth(doc.variables, from).name}" → "${nth(doc.variables, to).name}"`];
  });
  if (missing.length) {
    throw new Error(
      `No arrow leads ${missing.join(', ')}: draw it first, or name the variables in the order the arrows run.`,
    );
  }
  return places;
}
const namesOf = (doc: Doc): string => doc.variables.map(variable => `"${variable.name}"`).join(', ');
export const idOf = (variable: CausalVariable): string => (variable.id ??= newId());

/* how much room a variable takes, roughly, as the canvas draws it */
export const WIDTH = (name: string): number => Math.max(90, name.length * 8 + 28);
export const HEIGHT = 30;
/* A free place for a new variable: the first place on a widening ring around the middle of the diagram where it
   would touch no variable and no loop's mark. */
export function freePlace(doc: Doc, name: string): { x: number; y: number } {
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
      lines.push(`- "${nth(doc.variables, at).name}": ${pressureOf(doc, at)}`);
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

export const fn = (
  name: string,
  description: string,
  properties: AgentFunction<Doc>['parameters']['properties'],
  required: string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({ name, description, parameters: { type: 'object', properties, required }, run });

/* A function that changes the diagram changes it as the selected scenario has it, and what it changed is kept as a
   change of that scenario, as the Properties do; where None is selected it changes the diagram itself. */
export const inScenario = (one: AgentFunction<Doc>): AgentFunction<Doc> => ({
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
