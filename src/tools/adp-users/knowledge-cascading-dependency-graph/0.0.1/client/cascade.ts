/* How the state of every element of a cascading dependency graph is worked out: the share of its inputs that are still
   healthy (not red), with all of its inputs together 100%. A threshold says how much of an element's inputs must stay
   healthy for it to hold: the lower it is, the more of its inputs can fail before it turns. An element is

   - red where it is critical, whatever its inputs are;
   - red where at least one input is red and the share of healthy inputs is at most its knockout threshold (25% for a
     new element, so it turns red once three quarters of its inputs are red);
   - yellow where it is not red, has a warning threshold, at least one input is red and the share of healthy inputs is
     at most that threshold;
   - green otherwise, and so always where it has no inputs and is not critical.

   The graph may run in a circle, so the states are worked out as the smallest that hold together: every element starts
   green but the critical ones, and an element turns red once enough of its inputs are, again and again until none
   turns. An element only ever turns red, never back, so this ends after at most as many rounds as there are elements,
   and gives the same states whatever order the elements and dependencies are in. A circle of elements none of which is
   red does not make itself red: red starts at a critical element and cascades along the arrows from there. Then each
   element that is not red is yellow or green by its red inputs. A dependency that names no element, or an element
   itself, counts for nothing. Nothing here draws. */
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { CascadingDocument, CascadingElement, CascadingState } from '../document';
import { present } from '../../../../../core/platform/present';

/* the knockout threshold of an element */
export const knockoutOf = (element: DeepReadonly<CascadingElement>): number => element.knockout;

/* what is worked out of one element: its state, how many inputs it has and how many of them are red */
export interface Cascaded {
  state: CascadingState;
  inputs: number;
  red: number;
}

/* the inputs of every element, by its id: the ids of the elements it depends on, each once, without itself */
function inputsOf(doc: DeepReadonly<CascadingDocument>): Map<string, string[]> {
  const known = new Set(doc.elements.map(element => element.id));
  const inputs = new Map<string, string[]>(doc.elements.map(element => [element.id, []]));
  for (const dependency of doc.dependencies) {
    if (dependency.from === dependency.to || !known.has(dependency.from) || !known.has(dependency.to)) {
      continue;
    }
    const of = present(inputs.get(dependency.to), 'inputs.get(dependency.to)');
    if (!of.includes(dependency.from)) {
      of.push(dependency.from);
    }
  }
  return inputs;
}

/* whether the share of healthy inputs has fallen to a threshold in percent: at least one input red, and the share of
   those that are not at most it */
const reaches = (red: number, inputs: number, threshold: number): boolean =>
  red > 0 && inputs > 0 && (inputs - red) * 100 <= threshold * inputs;

/* The state of every element, by its id. An element whose id another before it has is worked out as that one. */
export function cascade(doc: DeepReadonly<CascadingDocument>): Map<string, Cascaded> {
  const inputs = inputsOf(doc);
  const elements = new Map<string, DeepReadonly<CascadingElement>>();
  for (const element of doc.elements) {
    if (!elements.has(element.id)) {
      elements.set(element.id, element);
    }
  }
  const red = new Set<string>();
  for (const [id, element] of elements) {
    if (element.critical) {
      red.add(id);
    }
  }
  const redInputs = (id: string): number =>
    present(inputs.get(id), 'inputs.get(id)').filter(input => red.has(input)).length;
  /* until no element turns red */
  for (let turned = true; turned;) {
    turned = false;
    for (const [id, element] of elements) {
      if (red.has(id)) {
        continue;
      }
      if (reaches(redInputs(id), present(inputs.get(id), 'inputs.get(id)').length, knockoutOf(element))) {
        red.add(id);
        turned = true;
      }
    }
  }
  const states = new Map<string, Cascaded>();
  for (const [id, element] of elements) {
    const [count, of] = [redInputs(id), present(inputs.get(id), 'inputs.get(id)').length];
    const state: CascadingState = red.has(id)
      ? 'red'
      : element.warning !== undefined && reaches(count, of, element.warning)
        ? 'yellow'
        : 'green';
    states.set(id, { state, inputs: of, red: count });
  }
  return states;
}

/* what each state is called, and its colour as the page draws it */
export const STATES: Record<CascadingState, { label: string; colour: string }> = {
  green: { label: 'Green', colour: 'green' },
  yellow: { label: 'Yellow', colour: 'yellow' },
  red: { label: 'Red', colour: 'red' },
};

/* why an element is in its state, in words */
export function whySaid(element: DeepReadonly<CascadingElement>, worked: Cascaded): string {
  if (element.critical) {
    return 'Critical: always red.';
  }
  if (!worked.inputs) {
    return 'No inputs: green.';
  }
  const healthy = worked.inputs - worked.red;
  const share = Math.round((healthy * 100) / worked.inputs);
  const of = `${healthy} of ${worked.inputs} input${worked.inputs === 1 ? '' : 's'} healthy (${share}%)`;
  if (worked.state === 'red') {
    return `${of}, at most the knockout threshold of ${knockoutOf(element)}%.`;
  }
  if (worked.state === 'yellow') {
    return `${of}, at most the warning threshold of ${element.warning}%.`;
  }
  return `${of}.`;
}
