/* What is said of a causal loop diagram beside its variables, arrows and loops: what is better for a variable (its
   Inspection), the external pressure its originating variables start with, and the scenarios that overwrite those
   values and the impact of a variable. The Properties change them as a person does, and the agent as it is asked;
   nothing here imports a page, for the agent runs where there is none. A variable, a loop and a scenario get an id
   when they are made, by which the changes of several people are told apart while the diagram is shared (spec 102). */
import type { DeepReadonly } from '../../../../core/client/common/tool/kit';
import type { CausalLoopDocument, CausalScenario, CausalScenarioValue, CausalVariable, Inspection } from '../document';

/* a new id of a variable, a loop or a scenario: twelve letters and digits at random, as the end of a ShortGuid is */
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const ID_LENGTH = 12;
export const newLoopsId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(ID_LENGTH))].map(byte => DIGITS[byte % DIGITS.length]).join('');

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

/* the variables that originate: those with outputs and without any inputs, whose external pressure a diagram holds */
export const originating = (doc: DeepReadonly<CausalLoopDocument>): number[] =>
  doc.variables.map((_, at) => at).filter(at => !doc.links.some(link => link.to === at));

/* the scenario that is selected, or nothing where None is selected or the diagram holds no scenario */
export const selectedScenario = (doc: DeepReadonly<CausalLoopDocument>): DeepReadonly<CausalScenario> | undefined =>
  doc.scenario ? doc.scenarios?.find(one => one.id === doc.scenario) : undefined;

/* the variations a scenario makes, in the order of the diagram's variables: each the name of a variable and what the
   scenario overwrites of it, its pressure and its impact; an overwrite that says nothing, or of a variable that is
   gone, is no variation */
export function variationsOf(
  doc: DeepReadonly<CausalLoopDocument>,
  scenario: DeepReadonly<CausalScenario>,
): [name: string, varied: string][] {
  const values = scenario.values ?? [];
  return doc.variables.flatMap((variable): [string, string][] => {
    const value = variable.id ? values.find(one => one.variable === variable.id) : undefined;
    if (!value) return [];
    const bits = [
      value.pressure !== undefined ? `pressure ${value.pressure}` : '',
      value.impact !== undefined && value.impact !== 1 ? `impact ${impactText(value.impact)}` : '',
    ].filter(Boolean);
    return bits.length ? [[variable.name, bits.join(' · ')]] : [];
  });
}

/* what is better for a variable: what it says, or neutral where it says none */
export const inspectionOf = (variable: CausalVariable | undefined): Inspection => variable?.inspect ?? 'neutral';

/* the value a variable starts with: the selected scenario's overwrite of it, or its own, or one half */
export function pressureOf(doc: DeepReadonly<CausalLoopDocument>, at: number): number {
  const variable = doc.variables[at];
  if (!variable) return 0.5;
  const overwrite = selectedScenario(doc)?.values?.find(one => one.variable === variable.id);
  return overwrite?.pressure ?? variable.pressure ?? 0.5;
}
/* the factor a variable's outgoing influence is multiplied with in the selected scenario: 1 where it is none */
export function impactOf(doc: DeepReadonly<CausalLoopDocument>, at: number): number {
  const variable = doc.variables[at];
  const overwrite = variable && selectedScenario(doc)?.values?.find(one => one.variable === variable.id);
  return overwrite?.impact ?? 1;
}

/* what is better for a variable: neutral takes the saying away again, the others keep it */
export function setInspection(doc: CausalLoopDocument, at: number, inspect: Inspection): void {
  const variable = doc.variables[at];
  if (!variable) return;
  if (inspect === 'neutral') delete variable.inspect;
  else variable.inspect = inspect;
}
/* the overwrite a scenario holds of a variable, made where there is none yet; the variable gets an id to be known by */
function overwriteOf(doc: CausalLoopDocument, at: number): CausalScenarioValue | undefined {
  const scenario = doc.scenario ? doc.scenarios?.find(one => one.id === doc.scenario) : undefined;
  const variable = doc.variables[at];
  if (!scenario || !variable) return undefined;
  const id = (variable.id ??= newLoopsId());
  const values = (scenario.values ??= []);
  let found = values.find(one => one.variable === id);
  if (!found) values.push((found = { variable: id }));
  return found;
}
/* the value a variable starts with, told: where a scenario is selected it overwrites the diagram's own value, and
   where None is selected the diagram's own value is what it is. It is kept to steps of 0.05, as the slider steps. */
export function setPressure(doc: CausalLoopDocument, at: number, pressure: number): void {
  const within = Math.min(1, Math.max(0, Math.round(pressure * 20) / 20));
  const overwrite = overwriteOf(doc, at);
  if (overwrite) overwrite.pressure = within;
  else if (doc.variables[at]) doc.variables[at].pressure = within;
}
/* the factor a variable's outgoing influence is multiplied with in the selected scenario; 1 takes it away again */
export function setImpact(doc: CausalLoopDocument, at: number, factor: number): void {
  const overwrite = overwriteOf(doc, at);
  if (!overwrite) return;
  if (factor === 1) delete overwrite.impact;
  else overwrite.impact = factor;
}
/* a new scenario, named without one already having that name */
export function addScenario(doc: CausalLoopDocument, name = 'New scenario'): void {
  const scenarios = (doc.scenarios ??= []);
  let said = name;
  for (let at = 2; scenarios.some(one => one.name === said); at++) said = `${name} ${at}`;
  scenarios.push({ id: newLoopsId(), name: said, values: [] });
}
/* what a scenario is called anew, keeping its name the one no other scenario has */
export function renameScenario(doc: CausalLoopDocument, id: string, name: string): void {
  const scenarios = doc.scenarios ?? [];
  const scenario = scenarios.find(one => one.id === id);
  if (!scenario) return;
  const said = name.trim() || scenario.name;
  let named = said;
  for (let at = 2; scenarios.some(one => one.id !== id && one.name === named); at++) named = `${said} ${at}`;
  scenario.name = named;
}
/* takes a scenario away, with its overwrites; where it was the one that is selected, None is selected */
export function removeScenario(doc: CausalLoopDocument, id: string): void {
  doc.scenarios = doc.scenarios?.filter(one => one.id !== id);
  if (!doc.scenarios?.length) delete doc.scenarios;
  if (doc.scenario === id) delete doc.scenario;
}
/* which scenario is selected: its id, or nothing for None, where the diagram's own values are what a person changes */
export function selectScenario(doc: CausalLoopDocument, id: string): void {
  if (id && !doc.scenarios?.some(one => one.id === id)) return;
  if (id) doc.scenario = id;
  else delete doc.scenario;
}
