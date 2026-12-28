/* What changes a document of Switching plan: the page and the agent make every change with these, so that both do the same. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { Step, ToolDocument } from '../document';

/** Adds a step, and answers it. */
export function addStep(doc: ToolDocument, name: string, about = '', place = '', id: string = newShortGuid()): Step {
  const step: Step = {
    id,
    name: name.trim() || 'New step',
    ...(place.trim() ? { place: place.trim() } : {}),
    ...(about.trim() ? { about: about.trim() } : {}),
  };
  doc.steps.push(step);
  return step;
}
/** Gives a step another name or says something else of it; one that is gone stays gone. */
export function setStep(
  doc: ToolDocument,
  id: string,
  change: { name?: string; place?: string; about?: string; done?: boolean },
): void {
  const step = doc.steps.find(one => one.id === id);
  if (!step) {
    return;
  }
  if (change.name !== undefined) {
    step.name = change.name.trim() || step.name;
  }
  for (const part of ['place', 'about'] as const) {
    const text = change[part]?.trim();
    if (text) {
      step[part] = text;
    } else if (text === '') {
      delete step[part];
    }
  }
  if (change.done === true) {
    step.done = true;
  } else if (change.done === false) {
    delete step.done;
  }
}
export function removeStep(doc: ToolDocument, id: string): void {
  doc.steps = doc.steps.filter(one => one.id !== id);
}
/** Puts a step before the one that has a place, counted from 0. */
export function moveStep(doc: ToolDocument, id: string, to: number): void {
  const at = doc.steps.findIndex(one => one.id === id);
  if (at >= 0) {
    const [step] = doc.steps.splice(at, 1);
    doc.steps.splice(Math.max(0, to), 0, step);
  }
}
