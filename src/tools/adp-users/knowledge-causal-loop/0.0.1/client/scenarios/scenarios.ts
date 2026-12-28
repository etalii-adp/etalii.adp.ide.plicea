/* What is said of a causal loop diagram beside its variables, arrows and loops: what is better for a variable (its
   Inspection), the external pressure its originating variables start with, and the scenarios of the diagram. A
   scenario is what it changes of the diagram (None): the pressure and the impact of variables, the variables, arrows
   and loops it adds or takes away, and the effect or delay of an arrow it says otherwise. Where a scenario is
   selected, the tool shows the diagram as the scenario has it (effectiveOf), and what a person changes there is kept
   as a change of the scenario (changeInScenario); where variables and loops are, what they are called, what is better
   for a variable and how an arrow bends stay the diagram's own. The Properties change them as a person does, and the
   agent as it is asked; nothing here imports a page, for the agent runs where there is none. A variable, a loop and a
   scenario get an id when they are made, by which the changes of several people are told apart while the diagram is
   shared (spec 102), and by which a scenario names what it changes. */
import { newShortGuid } from '../../../../../../core/platform/ids';
import type {
  CausalLink,
  CausalLoop,
  CausalLoopDocument,
  CausalScenario,
  CausalScenarioLink,
  CausalScenarioLoop,
  CausalScenarioValue,
  CausalScenarioVariable,
  CausalVariable,
  Inspection,
} from '../../document';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import { nth, present } from '../../../../../../core/platform/present';
import { drop } from '../../../../../../core/platform/drop';

/* a new id of a variable, a loop or a scenario: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newLoopsId = newShortGuid;

/* what may be said of what is better for a variable, in the order the Properties offer it */
export const INSPECTS = ['neutral', 'full', 'empty', 'middle'] as const satisfies readonly Inspection[];
/* what each of them is called */
export const INSPECT_LABELS: Record<Inspection, string> = {
  neutral: 'Neutral',
  full: 'Full is better',
  empty: 'Empty is better',
  middle: 'Middle is better',
};
/* the factors a scenario's Impact steps through, and how one of them is said */
export const IMPACTS = [-10, -5, -3, -2, 1, 2, 3, 5, 10] as const;
export const impactText = (factor: number): string => (factor === 1 ? '1' : factor > 0 ? `+${factor}x` : `${factor}x`);
/* the value a variable starts with where nothing says one */
export const HALF = 0.5;
/* a pressure kept to the steps of 0.05 the slider steps by, from 0 to 1 */
export const pressureWithin = (pressure: number): number => Math.min(1, Math.max(0, Math.round(pressure * 20) / 20));

/* the variables that originate: those with outputs and without any inputs, whose external pressure a diagram holds */
export const originating = (doc: DeepReadonly<CausalLoopDocument>): number[] =>
  doc.variables.map((_, at) => at).filter(at => !doc.links.some(link => link.to === at));

/* the scenario that is selected, or nothing where None is selected or the diagram holds no scenario */
export const selectedScenario = (doc: DeepReadonly<CausalLoopDocument>): DeepReadonly<CausalScenario> | undefined =>
  doc.scenario ? doc.scenarios?.find(one => one.id === doc.scenario) : undefined;
export const scenarioOf = (doc: CausalLoopDocument, id: string | undefined): CausalScenario | undefined =>
  id ? doc.scenarios?.find(one => one.id === id) : undefined;

/* the key of an arrow from one variable to another, by their ids */
export const keyOf = (from: string, to: string): string => `${from}>${to}`;
export const copyOf = <T>(value: DeepReadonly<T> | T): T => JSON.parse(JSON.stringify(value)) as T;

/* ---- the diagram as a scenario has it --------------------------------------------------------------------------- */

/* The diagram as the selected scenario has it, a copy of its own: the variables, arrows and loops it takes away are
   gone, those it adds come after the diagram's, an arrow says the effect and delay the scenario says, and a variable
   starts with the pressure and carries the impact the scenario says. Where None is selected it is the diagram. */
export function effectiveOf(doc: DeepReadonly<CausalLoopDocument>): CausalLoopDocument {
  const copy = copyOf<CausalLoopDocument>(doc);
  const scenario = scenarioOf(copy, copy.scenario);
  return scenario ? appliedOf(copy, scenario) : copy;
}
/* the same, the one time for each document as it is: the tool draws what it is given, and is given the same */
const shownBefore = new WeakMap<object, CausalLoopDocument>();
/* The causal loop diagram as its scenario shows it, worked out once for each document. */
export function shownOf(doc: DeepReadonly<CausalLoopDocument>): DeepReadonly<CausalLoopDocument> {
  let shown = shownBefore.get(doc);
  if (!shown) {
    shownBefore.set(doc, (shown = effectiveOf(doc)));
  }
  return shown;
}
function appliedOf(base: CausalLoopDocument, scenario: CausalScenario): CausalLoopDocument {
  const removed = new Set(scenario.variables?.flatMap(one => (one.removed ? [one.id] : [])));
  const kept = base.variables.filter(variable => !(variable.id && removed.has(variable.id)));
  const have = new Set(kept.flatMap(variable => (variable.id ? [variable.id] : [])));
  const added = (scenario.variables ?? []).flatMap((one): CausalVariable[] =>
    one.added && !have.has(one.id) ? [addedVariableOf(one)] : [],
  );
  const variables = [...kept, ...added];
  const place = new Map(variables.map((variable, at) => [variable.id ?? '', at]));
  const said = new Map((scenario.links ?? []).map(one => [keyOf(one.from, one.to), one]));
  const links: CausalLink[] = [];
  for (const link of base.links) {
    const [from, to] = [base.variables[link.from], base.variables[link.to]];
    const [at, too] = [from ? variables.indexOf(from) : -1, to ? variables.indexOf(to) : -1];
    if (!from || !to || at < 0 || too < 0) {
      continue;
    }
    const one = from.id && to.id ? said.get(keyOf(from.id, to.id)) : undefined;
    if (one?.removed) {
      continue;
    }
    const delay = one?.delay ?? !!link.delay;
    links.push({
      from: at,
      to: too,
      sign: one?.sign ?? link.sign,
      ...(delay ? { delay: true } : {}),
      ...(link.flipped ? { flipped: true } : {}),
    });
  }
  for (const one of scenario.links ?? []) {
    const [at, too] = [place.get(one.from), place.get(one.to)];
    if (!one.added || at === undefined || too === undefined || at === too) {
      continue;
    }
    if (links.some(link => link.from === at && link.to === too)) {
      continue;
    }
    links.push({
      from: at,
      to: too,
      sign: one.sign ?? '+',
      ...(one.delay ? { delay: true } : {}),
      ...(one.flipped ? { flipped: true } : {}),
    });
  }
  const gone = new Set(scenario.loops?.flatMap(one => (one.removed ? [one.id] : [])));
  const loops = [
    ...base.loops.filter(loop => !(loop.id && gone.has(loop.id))),
    ...(scenario.loops ?? []).flatMap((one): CausalLoop[] => (one.added ? [addedLoopOf(one)] : [])),
  ];
  for (const variable of variables) {
    const value = variable.id ? scenario.values?.find(one => one.variable === variable.id) : undefined;
    if (value?.pressure !== undefined) {
      variable.pressure = value.pressure;
    }
    if (value?.impact !== undefined && value.impact !== 1) {
      variable.impact = value.impact;
    }
  }
  return { ...base, variables, links, loops };
}
export const addedVariableOf = (one: CausalScenarioVariable): CausalVariable => ({
  id: one.id,
  name: one.name ?? 'Variable',
  x: one.x ?? 0,
  y: one.y ?? 0,
  ...(one.link !== undefined ? { link: one.link } : {}),
  ...(one.inspect !== undefined ? { inspect: one.inspect } : {}),
});
export const addedLoopOf = (one: CausalScenarioLoop): CausalLoop => ({
  id: one.id,
  name: one.name ?? 'Loop',
  type: one.type ?? 'R',
  x: one.x ?? 0,
  y: one.y ?? 0,
  ...(one.members ? { members: [...one.members] } : {}),
});
/* what the diagram as a scenario has it says otherwise than the diagram, kept as that scenario's changes; where
   variables and loops are, their names, Inspection and how an arrow bends go to the diagram itself */
export function keptAs(base: CausalLoopDocument, shown: CausalLoopDocument, scenario: CausalScenario): void {
  for (const one of [...shown.variables, ...shown.loops]) {
    one.id ??= newLoopsId();
  }
  const own = new Map(base.variables.map(variable => [present(variable.id, 'variable.id'), variable]));
  const now = new Map(shown.variables.map(variable => [present(variable.id, 'variable.id'), variable]));
  const variables: CausalScenarioVariable[] = [];
  const values: CausalScenarioValue[] = [];
  for (const variable of base.variables) {
    const there = now.get(present(variable.id, 'variable.id'));
    if (!there) {
      variables.push({ id: present(variable.id, 'variable.id'), removed: true });
      continue;
    }
    variable.name = there.name;
    variable.x = there.x;
    variable.y = there.y;
    if (there.link !== undefined) {
      variable.link = there.link;
    } else {
      delete variable.link;
    }
    if (there.inspect && there.inspect !== 'neutral') {
      variable.inspect = there.inspect;
    } else {
      delete variable.inspect;
    }
  }
  for (const variable of shown.variables) {
    const before = own.get(present(variable.id, 'variable.id'));
    if (!before) {
      variables.push({
        id: present(variable.id, 'variable.id'),
        added: true,
        name: variable.name,
        x: variable.x,
        y: variable.y,
        ...(variable.link !== undefined ? { link: variable.link } : {}),
        ...(variable.inspect && variable.inspect !== 'neutral' ? { inspect: variable.inspect } : {}),
      });
    }
    const pressure =
      variable.pressure !== undefined && (!before || variable.pressure !== (before.pressure ?? HALF))
        ? pressureWithin(variable.pressure)
        : undefined;
    const impact = variable.impact !== undefined && variable.impact !== 1 ? variable.impact : undefined;
    if (pressure !== undefined || impact !== undefined) {
      values.push({
        variable: present(variable.id, 'variable.id'),
        ...(pressure !== undefined ? { pressure } : {}),
        ...(impact !== undefined ? { impact } : {}),
      });
    }
  }
  /* the arrows, by the variables they join; an arrow of a variable the scenario takes away goes with it */
  const arrowsOf = (doc: CausalLoopDocument): Map<string, CausalLink> =>
    new Map(
      doc.links.flatMap(link => {
        const [from, to] = [doc.variables[link.from]?.id, doc.variables[link.to]?.id];
        return from && to ? [[keyOf(from, to), link] as [string, CausalLink]] : [];
      }),
    );
  const [ownArrows, nowArrows] = [arrowsOf(base), arrowsOf(shown)];
  const links: CausalScenarioLink[] = [];
  for (const [key, link] of ownArrows) {
    const [from, to] = [
      present(nth(base.variables, link.from).id, 'base.variables[link.from].id'),
      present(nth(base.variables, link.to).id, 'base.variables[link.to].id'),
    ];
    if (!now.has(from) || !now.has(to)) {
      continue;
    }
    const there = nowArrows.get(key);
    if (!there) {
      links.push({ from, to, removed: true });
      continue;
    }
    if (there.flipped) {
      link.flipped = true;
    } else {
      delete link.flipped;
    }
    const sign = there.sign !== link.sign ? there.sign : undefined;
    const delay = !!there.delay !== !!link.delay ? !!there.delay : undefined;
    if (sign !== undefined || delay !== undefined) {
      links.push({ from, to, ...(sign !== undefined ? { sign } : {}), ...(delay !== undefined ? { delay } : {}) });
    }
  }
  for (const [key, link] of nowArrows) {
    if (ownArrows.has(key)) {
      continue;
    }
    links.push({
      from: present(nth(shown.variables, link.from).id, 'shown.variables[link.from].id'),
      to: present(nth(shown.variables, link.to).id, 'shown.variables[link.to].id'),
      added: true,
      sign: link.sign,
      ...(link.delay ? { delay: true } : {}),
      ...(link.flipped ? { flipped: true } : {}),
    });
  }
  const ownLoops = new Map(base.loops.map(loop => [present(loop.id, 'loop.id'), loop]));
  const nowLoops = new Map(shown.loops.map(loop => [present(loop.id, 'loop.id'), loop]));
  const loops: CausalScenarioLoop[] = [];
  for (const loop of base.loops) {
    const there = nowLoops.get(present(loop.id, 'loop.id'));
    if (!there) {
      loops.push({ id: present(loop.id, 'loop.id'), removed: true });
      continue;
    }
    loop.name = there.name;
    loop.type = there.type;
    loop.x = there.x;
    loop.y = there.y;
    if (there.members) {
      loop.members = [...there.members];
    } else {
      delete loop.members;
    }
  }
  for (const loop of shown.loops) {
    if (!ownLoops.has(present(loop.id, 'loop.id'))) {
      loops.push({
        id: present(loop.id, 'loop.id'),
        added: true,
        name: loop.name,
        type: loop.type,
        x: loop.x,
        y: loop.y,
        ...(loop.members ? { members: [...loop.members] } : {}),
      });
    }
  }
  setOrDrop(scenario, 'values', values);
  setOrDrop(scenario, 'variables', variables);
  setOrDrop(scenario, 'links', links);
  setOrDrop(scenario, 'loops', loops);
}
/* Sets a value of a scenario, or drops it where it changes nothing. */
export function setOrDrop<K extends 'values' | 'variables' | 'links' | 'loops'>(
  scenario: CausalScenario,
  key: K,
  list: NonNullable<CausalScenario[K]>,
): void {
  if (list.length) {
    scenario[key] = list;
  } else {
    drop(scenario, key);
  }
}
