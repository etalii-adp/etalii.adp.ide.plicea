/* What is wrong with a document of Switching plan: what keeps the tool from reading it, and what a person has to put right. */
import {
  document as documentOf,
  first,
  flag,
  list,
  maybe,
  needed,
  object,
  text,
} from '../../../../../core/platform/client/reading';
import type { ToolDocument } from '../document';

/** What keeps the tool from reading a document, or nothing. */
export const readsDocument = documentOf(held =>
  needed(
    held.steps,
    'steps',
    list(
      object((step, at) =>
        first(
          needed(step.id, at + '.id', text),
          needed(step.name, at + '.name', text),
          maybe(step.place, at + '.place', text),
          maybe(step.about, at + '.about', text),
          maybe(step.done, at + '.done', flag),
        ),
      ),
    ),
  ),
);

/** What is wrong with a document that can be read, each in a sentence. */
export function findingsOf(doc: ToolDocument): string[] {
  const seen = new Set<string>();
  return doc.steps.flatMap((step, at) => {
    const found = step.name.trim() ? [] : ['Step ' + (at + 1) + ' has no name.'];
    if (seen.has(step.id)) {
      found.push('"' + step.name + '" has the id of another step.');
    }
    if (step.done && doc.steps.slice(0, at).some(one => !one.done)) {
      found.push('"' + step.name + '" is done before a step that comes first.');
    }
    seen.add(step.id);
    return found;
  });
}
