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
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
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
} from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { present } from '../../../../../core/platform/present';
import { drop } from '../../../../../core/platform/drop';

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
const HALF = 0.5;
/* a pressure kept to the steps of 0.05 the slider steps by, from 0 to 1 */
export const pressureWithin = (pressure: number): number => Math.min(1, Math.max(0, Math.round(pressure * 20) / 20));

/* the variables that originate: those with outputs and without any inputs, whose external pressure a diagram holds */
export const originating = (doc: DeepReadonly<CausalLoopDocument>): number[] =>
  doc.variables.map((_, at) => at).filter(at => !doc.links.some(link => link.to === at));

/* the scenario that is selected, or nothing where None is selected or the diagram holds no scenario */
export const selectedScenario = (doc: DeepReadonly<CausalLoopDocument>): DeepReadonly<CausalScenario> | undefined =>
  doc.scenario ? doc.scenarios?.find(one => one.id === doc.scenario) : undefined;
const scenarioOf = (doc: CausalLoopDocument, id: string | undefined): CausalScenario | undefined =>
  id ? doc.scenarios?.find(one => one.id === id) : undefined;

/* the key of an arrow from one variable to another, by their ids */
const keyOf = (from: string, to: string): string => `${from}>${to}`;
const copyOf = <T>(value: DeepReadonly<T> | T): T => JSON.parse(JSON.stringify(value)) as T;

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
    const [at, too] = [variables.indexOf(from), variables.indexOf(to)];
    if (!from || !to || at < 0 || too < 0) {
      continue;
    }
    const one = from.id && to.id ? said.get(keyOf(from.id, to.id)) : undefined;
    if (one?.removed) {
      continue;
    }
    const delay = one?.delay !== undefined ? one.delay : !!link.delay;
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
const addedVariableOf = (one: CausalScenarioVariable): CausalVariable => ({
  id: one.id,
  name: one.name ?? 'Variable',
  x: one.x ?? 0,
  y: one.y ?? 0,
  ...(one.link !== undefined ? { link: one.link } : {}),
  ...(one.inspect !== undefined ? { inspect: one.inspect } : {}),
});
const addedLoopOf = (one: CausalScenarioLoop): CausalLoop => ({
  id: one.id,
  name: one.name ?? 'Loop',
  type: one.type ?? 'R',
  x: one.x ?? 0,
  y: one.y ?? 0,
  ...(one.members ? { members: [...one.members] } : {}),
});

/* ---- a change made where a scenario is selected ---------------------------------------------------------------- */

/* Changes the diagram as the selected scenario has it, and keeps what changed as a change of that scenario; where
   None is selected the diagram itself is changed. What by answers is answered. A scenario's changes of what is gone
   go with it afterwards, wherever the change was made. */
export function changeInScenario<T>(doc: CausalLoopDocument, by: (shown: CausalLoopDocument) => T): T {
  const scenario = scenarioOf(doc, doc.scenario);
  if (!scenario) {
    const answer = by(doc);
    for (const variable of doc.variables) {
      delete variable.impact;
    }
    tidyScenarios(doc);
    return answer;
  }
  for (const one of [...doc.variables, ...doc.loops]) {
    one.id ??= newLoopsId();
  }
  const shown = effectiveOf(doc);
  const answer = by(shown);
  const kept = scenarioOf(shown, scenario.id);
  if (kept) {
    keptAs(doc, shown, kept);
  }
  doc.scenarios = shown.scenarios;
  if (shown.scenario) {
    doc.scenario = shown.scenario;
  } else {
    delete doc.scenario;
  }
  if (!doc.scenarios?.length) {
    delete doc.scenarios;
  }
  tidyScenarios(doc);
  return answer;
}
/* what the diagram as a scenario has it says otherwise than the diagram, kept as that scenario's changes; where
   variables and loops are, their names, Inspection and how an arrow bends go to the diagram itself */
function keptAs(base: CausalLoopDocument, shown: CausalLoopDocument, scenario: CausalScenario): void {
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
      present(base.variables[link.from].id, 'base.variables[link.from].id'),
      present(base.variables[link.to].id, 'base.variables[link.to].id'),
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
      from: present(shown.variables[link.from].id, 'shown.variables[link.from].id'),
      to: present(shown.variables[link.to].id, 'shown.variables[link.to].id'),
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
function setOrDrop<K extends 'values' | 'variables' | 'links' | 'loops'>(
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

/* A scenario's changes of what is there no more go with it: of a variable, an arrow or a loop the diagram took away,
   or an added arrow whose variable is gone. */
export function tidyScenarios(doc: CausalLoopDocument): void {
  const variables = new Set(doc.variables.flatMap(variable => (variable.id ? [variable.id] : [])));
  const loops = new Set(doc.loops.flatMap(loop => (loop.id ? [loop.id] : [])));
  for (const scenario of doc.scenarios ?? []) {
    const known = new Set([
      ...variables,
      ...(scenario.variables ?? []).flatMap(one => (one.added && !variables.has(one.id) ? [one.id] : [])),
    ]);
    const arrows = new Set(
      doc.links.flatMap(link => {
        const [from, to] = [doc.variables[link.from]?.id, doc.variables[link.to]?.id];
        return from && to ? [keyOf(from, to)] : [];
      }),
    );
    if (scenario.variables) {
      setOrDrop(
        scenario,
        'variables',
        scenario.variables.filter(one => (one.removed ? variables.has(one.id) : !variables.has(one.id))),
      );
    }
    if (scenario.values) {
      setOrDrop(
        scenario,
        'values',
        scenario.values.filter(one => known.has(one.variable)),
      );
    }
    if (scenario.links) {
      setOrDrop(
        scenario,
        'links',
        scenario.links.filter(
          one =>
            known.has(one.from) &&
            known.has(one.to) &&
            (one.added ? !arrows.has(keyOf(one.from, one.to)) : arrows.has(keyOf(one.from, one.to))),
        ),
      );
    }
    if (scenario.loops) {
      setOrDrop(
        scenario,
        'loops',
        scenario.loops.filter(one => (one.removed ? loops.has(one.id) : !loops.has(one.id))),
      );
    }
  }
}

/* ---- what a scenario changes, as the Properties and the agent list it ------------------------------------------- */

/* one change a scenario makes of the diagram: what it is of, what it says, and enough to change or take it back */
export type ScenarioDelta =
  | { kind: 'pressure' | 'impact'; of: string; variable: string; value: number }
  | { kind: 'sign'; of: string; from: string; to: string; value: '+' | '-' }
  | { kind: 'delay'; of: string; from: string; to: string; value: boolean }
  | { kind: 'link-added'; of: string; from: string; to: string; value: '+' | '-'; delay: boolean }
  | { kind: 'link-removed' | 'link-reversed'; of: string; from: string; to: string }
  | { kind: 'variable-added' | 'variable-removed'; of: string; variable: string }
  | { kind: 'loop-added' | 'loop-removed'; of: string; loop: string };

/* what a delta says, in words: "pressure 0.2", "impact -3x", "lowers it (-)", "taken away" */
export function deltaText(delta: ScenarioDelta): string {
  switch (delta.kind) {
    case 'pressure':
      return `pressure ${delta.value}`;
    case 'impact':
      return `impact ${impactText(delta.value)}`;
    case 'sign':
      return delta.value === '+' ? 'raises it (+)' : 'lowers it (-)';
    case 'delay':
      return delta.value ? 'comes late' : 'comes at once';
    case 'link-added':
      return `added (${delta.value})${delta.delay ? ', late' : ''}`;
    case 'link-reversed':
      return 'turned round';
    case 'link-removed':
    case 'variable-removed':
    case 'loop-removed':
      return 'taken away';
    case 'variable-added':
    case 'loop-added':
      return 'added';
  }
}

/* What a scenario changes of the diagram, in the order the Properties list it: the variables it adds or takes away
   and their pressures and impacts, the arrows it adds, takes away, turns round or says otherwise, and the loops it
   adds or takes away. An arrow taken away and the one the other way added are one turned round. */
export function deltasOf(
  doc: DeepReadonly<CausalLoopDocument>,
  scenario: DeepReadonly<CausalScenario>,
): ScenarioDelta[] {
  const named = new Map<string, string>(
    doc.variables.flatMap(variable => (variable.id ? [[variable.id, variable.name]] : [])),
  );
  for (const one of scenario.variables ?? []) {
    if (one.added) {
      named.set(one.id, one.name ?? 'Variable');
    }
  }
  const nameOf = (id: string): string => named.get(id) ?? id;
  const arrow = (from: string, to: string): string => `${nameOf(from)} → ${nameOf(to)}`;
  const deltas: ScenarioDelta[] = [];
  for (const one of scenario.variables ?? []) {
    deltas.push({ kind: one.added ? 'variable-added' : 'variable-removed', of: nameOf(one.id), variable: one.id });
  }
  for (const one of scenario.values ?? []) {
    if (one.pressure !== undefined) {
      deltas.push({ kind: 'pressure', of: nameOf(one.variable), variable: one.variable, value: one.pressure });
    }
    if (one.impact !== undefined && one.impact !== 1) {
      deltas.push({ kind: 'impact', of: nameOf(one.variable), variable: one.variable, value: one.impact });
    }
  }
  const links = scenario.links ?? [];
  const turned = (one: DeepReadonly<CausalScenarioLink>): boolean =>
    links.some(other => other.from === one.to && other.to === one.from && (one.removed ? other.added : other.removed));
  for (const one of links) {
    const { from, to } = one;
    if (one.removed && turned(one)) {
      continue;
    }
    if (one.added && turned(one)) {
      deltas.push({ kind: 'link-reversed', of: arrow(from, to), from, to });
    } else if (one.added) {
      deltas.push({ kind: 'link-added', of: arrow(from, to), from, to, value: one.sign ?? '+', delay: !!one.delay });
    } else if (one.removed) {
      deltas.push({ kind: 'link-removed', of: arrow(from, to), from, to });
    } else {
      if (one.sign) {
        deltas.push({ kind: 'sign', of: arrow(from, to), from, to, value: one.sign });
      }
      if (one.delay !== undefined) {
        deltas.push({ kind: 'delay', of: arrow(from, to), from, to, value: one.delay });
      }
    }
  }
  const loopNames = new Map<string, string>(doc.loops.flatMap(loop => (loop.id ? [[loop.id, loop.name]] : [])));
  for (const one of scenario.loops ?? []) {
    deltas.push({
      kind: one.added ? 'loop-added' : 'loop-removed',
      of: one.added ? (one.name ?? 'Loop') : (loopNames.get(one.id) ?? one.id),
      loop: one.id,
    });
  }
  return deltas;
}

/* Takes a change back out of a scenario, so that it says what None says there again: a variable it added goes with
   its arrows and values, and an arrow turned round is turned back. */
export function revertDelta(doc: CausalLoopDocument, scenarioId: string, delta: ScenarioDelta): void {
  const scenario = scenarioOf(doc, scenarioId);
  if (!scenario) {
    return;
  }
  const same = (one: CausalScenarioLink, from: string, to: string): boolean => one.from === from && one.to === to;
  switch (delta.kind) {
    case 'pressure':
    case 'impact': {
      const value = scenario.values?.find(one => one.variable === delta.variable);
      if (value) {
        drop(value, delta.kind);
      }
      break;
    }
    case 'sign':
    case 'delay': {
      const link = scenario.links?.find(one => same(one, delta.from, delta.to));
      if (link) {
        drop(link, delta.kind);
      }
      break;
    }
    case 'link-added':
    case 'link-removed':
      scenario.links = scenario.links?.filter(one => !same(one, delta.from, delta.to));
      break;
    case 'link-reversed':
      scenario.links = scenario.links?.filter(
        one => !same(one, delta.from, delta.to) && !same(one, delta.to, delta.from),
      );
      break;
    case 'variable-added':
      scenario.values = scenario.values?.filter(one => one.variable !== delta.variable);
      scenario.links = scenario.links?.filter(one => one.from !== delta.variable && one.to !== delta.variable);
      scenario.variables = scenario.variables?.filter(one => one.id !== delta.variable);
      break;
    case 'variable-removed':
      scenario.variables = scenario.variables?.filter(one => one.id !== delta.variable);
      break;
    case 'loop-added':
    case 'loop-removed':
      scenario.loops = scenario.loops?.filter(one => one.id !== delta.loop);
      break;
  }
  emptied(scenario);
}
/* a scenario's lists and changes that say nothing are left out */
function emptied(scenario: CausalScenario): void {
  setOrDrop(
    scenario,
    'values',
    (scenario.values ?? []).filter(one => one.pressure !== undefined || (one.impact !== undefined && one.impact !== 1)),
  );
  setOrDrop(
    scenario,
    'links',
    (scenario.links ?? []).filter(one => one.added || one.removed || one.sign || one.delay !== undefined),
  );
  setOrDrop(scenario, 'variables', scenario.variables ?? []);
  setOrDrop(scenario, 'loops', scenario.loops ?? []);
}

/* the value a scenario holds of a variable, made where there is none yet */
function valueOf(scenario: CausalScenario, variable: string): CausalScenarioValue {
  const values = (scenario.values ??= []);
  let found = values.find(one => one.variable === variable);
  if (!found) {
    values.push((found = { variable }));
  }
  return found;
}
/* the pressure a scenario says a variable starts with, as its section in the Properties changes it */
export function setScenarioPressure(
  doc: CausalLoopDocument,
  scenarioId: string,
  variable: string,
  pressure: number,
): void {
  const scenario = scenarioOf(doc, scenarioId);
  if (scenario) {
    valueOf(scenario, variable).pressure = pressureWithin(pressure);
  }
}
/* the impact a scenario says a variable has; 1 takes it back */
export function setScenarioImpact(doc: CausalLoopDocument, scenarioId: string, variable: string, factor: number): void {
  const scenario = scenarioOf(doc, scenarioId);
  if (!scenario) {
    return;
  }
  valueOf(scenario, variable).impact = factor;
  emptied(scenario);
}
/* the effect a scenario says an arrow has, or whether it comes late; what the diagram says itself takes it back */
export function setScenarioLink(
  doc: CausalLoopDocument,
  scenarioId: string,
  from: string,
  to: string,
  said: { sign?: '+' | '-'; delay?: boolean },
): void {
  const scenario = scenarioOf(doc, scenarioId);
  const link = scenario?.links?.find(one => one.from === from && one.to === to);
  if (!scenario || !link) {
    return;
  }
  const own = doc.links.find(one => doc.variables[one.from]?.id === from && doc.variables[one.to]?.id === to);
  if (said.sign) {
    if (!link.added && own && own.sign === said.sign) {
      delete link.sign;
    } else {
      link.sign = said.sign;
    }
  }
  if (said.delay !== undefined) {
    if (link.added) {
      if (said.delay) {
        link.delay = true;
      } else {
        delete link.delay;
      }
    } else if (own && !!own.delay === said.delay) {
      delete link.delay;
    } else {
      link.delay = said.delay;
    }
  }
  emptied(scenario);
}

/* ---- pressures, impacts and Inspection, of the diagram as it is shown ---------------------------------------------- */

/* what is better for a variable: what it says, or neutral where it says none */
export const inspectionOf = (variable: CausalVariable | undefined): Inspection => variable?.inspect ?? 'neutral';

/* the value a variable starts with, in the diagram as it is shown: its own, or one half */
export const pressureOf = (doc: DeepReadonly<CausalLoopDocument>, at: number): number =>
  doc.variables[at]?.pressure ?? HALF;
/* the factor a variable's outgoing influence is multiplied with, in the diagram as it is shown: 1 where none is said */
export const impactOf = (doc: DeepReadonly<CausalLoopDocument>, at: number): number => doc.variables[at]?.impact ?? 1;

/* what is better for a variable: neutral takes the saying away again, the others keep it */
export function setInspection(doc: CausalLoopDocument, at: number, inspect: Inspection): void {
  const variable = doc.variables[at];
  if (!variable) {
    return;
  }
  if (inspect === 'neutral') {
    delete variable.inspect;
  } else {
    variable.inspect = inspect;
  }
}
/* the value a variable starts with, in the diagram as it is shown, kept to steps of 0.05 as the slider steps; where a
   scenario is selected, changeInScenario keeps it as the scenario's */
export function setPressure(doc: CausalLoopDocument, at: number, pressure: number): void {
  const variable = doc.variables[at];
  if (variable) {
    variable.pressure = pressureWithin(pressure);
  }
}
/* the factor a variable's outgoing influence is multiplied with, in the diagram as a scenario shows it; 1 takes it
   away again */
export function setImpact(doc: CausalLoopDocument, at: number, factor: number): void {
  const variable = doc.variables[at];
  if (!variable) {
    return;
  }
  if (factor === 1) {
    delete variable.impact;
  } else {
    variable.impact = factor;
  }
}

/* ---- the scenarios themselves ------------------------------------------------------------------------------------ */

/* a new scenario, named without one already having that name */
export function addScenario(doc: CausalLoopDocument, name = 'New scenario'): void {
  const scenarios = (doc.scenarios ??= []);
  let said = name;
  for (let at = 2; scenarios.some(one => one.name === said); at++) {
    said = `${name} ${at}`;
  }
  scenarios.push({ id: newLoopsId(), name: said });
}
/* what a scenario is called anew, keeping its name the one no other scenario has */
export function renameScenario(doc: CausalLoopDocument, id: string, name: string): void {
  const scenarios = doc.scenarios ?? [];
  const scenario = scenarios.find(one => one.id === id);
  if (!scenario) {
    return;
  }
  const said = name.trim() || scenario.name;
  let named = said;
  for (let at = 2; scenarios.some(one => one.id !== id && one.name === named); at++) {
    named = `${said} ${at}`;
  }
  scenario.name = named;
}
/* takes a scenario away, with its changes; where it was the one that is selected, None is selected */
export function removeScenario(doc: CausalLoopDocument, id: string): void {
  doc.scenarios = doc.scenarios?.filter(one => one.id !== id);
  if (!doc.scenarios?.length) {
    delete doc.scenarios;
  }
  if (doc.scenario === id) {
    delete doc.scenario;
  }
}
/* which scenario is selected: its id, or nothing for None, where the diagram itself is what a person changes */
export function selectScenario(doc: CausalLoopDocument, id: string): void {
  if (id && !doc.scenarios?.some(one => one.id === id)) {
    return;
  }
  if (id) {
    doc.scenario = id;
  } else {
    delete doc.scenario;
  }
}

/* The diagram with everything any scenario adds as well, as the visualization lays it out once: the diagram's
   variables, arrows and loops, then those each scenario adds that no earlier one did. */
export function everythingOf(doc: DeepReadonly<CausalLoopDocument>): CausalLoopDocument {
  const all = copyOf<CausalLoopDocument>(doc);
  delete all.scenario;
  for (const scenario of all.scenarios ?? []) {
    const have = new Set(all.variables.flatMap(variable => (variable.id ? [variable.id] : [])));
    for (const one of scenario.variables ?? []) {
      if (one.added && !have.has(one.id)) {
        all.variables.push(addedVariableOf(one));
      }
    }
    const place = new Map(all.variables.map((variable, at) => [variable.id ?? '', at]));
    for (const one of scenario.links ?? []) {
      const [from, to] = [place.get(one.from), place.get(one.to)];
      if (!one.added || from === undefined || to === undefined || from === to) {
        continue;
      }
      if (all.links.some(link => link.from === from && link.to === to)) {
        continue;
      }
      all.links.push({
        from,
        to,
        sign: one.sign ?? '+',
        ...(one.delay ? { delay: true } : {}),
        ...(one.flipped ? { flipped: true } : {}),
      });
    }
    const loops = new Set(all.loops.flatMap(loop => (loop.id ? [loop.id] : [])));
    for (const one of scenario.loops ?? []) {
      if (one.added && !loops.has(one.id)) {
        all.loops.push(addedLoopOf(one));
      }
    }
  }
  delete all.scenarios;
  return all;
}
