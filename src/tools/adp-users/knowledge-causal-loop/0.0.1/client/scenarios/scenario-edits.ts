/* Edits of a scenario: its impacts, its links, what is inspected, and scenarios as a whole. */
import type {
  CausalLoopDocument,
  CausalScenario,
  CausalScenarioValue,
  CausalVariable,
  Inspection,
} from '../../document';
import { HALF, addedLoopOf, addedVariableOf, copyOf, newLoopsId, pressureWithin, scenarioOf } from './scenarios';
import { emptied } from './scenario-deltas';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';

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
