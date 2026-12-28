/* What a scenario changes of a causal loop diagram, in words, and taking a change back. */
import type { CausalLoopDocument, CausalScenario, CausalScenarioLink } from '../../document';
import { effectiveOf, impactText, keptAs, keyOf, newLoopsId, scenarioOf, setOrDrop } from './scenarios';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import { drop } from '../../../../../../core/platform/drop';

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
export function emptied(scenario: CausalScenario): void {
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
