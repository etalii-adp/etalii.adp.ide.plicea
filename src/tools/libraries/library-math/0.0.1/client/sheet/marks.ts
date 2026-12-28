/* What is marked in the formulas of a sheet: the definition and the uses of the name at the caret, and the item that is
   selected; and what is wrong with a card or a step. */
import type { SheetFinding, Typing } from './form';
import { partsOfKey } from './names';
import { caretRow } from '../../notation/keys';
import { type Sheet, definitionsOf, nameOf, usesOf } from '../../public';
import { markKey } from '../formula';

/* the name at the caret of the formula that is typed in */
function nameAtCaret({ state }: Typing): string | undefined {
  const row = caretRow(state);
  const beside = row[state.caret.at - 1] ?? row[state.caret.at];
  return beside && nameOf(beside);
}

/** The classes of the items that are marked, by the step they are in and their place in it. */
export function markedIn(
  sheet: Sheet,
  typing: Typing | null,
  ids: readonly string[],
): ReadonlyMap<string, Map<string, string>> {
  const marked = new Map<string, Map<string, string>>();
  const mark = (step: string, key: string, name: string): void => {
    const marks = marked.get(step) ?? new Map<string, string>();
    marked.set(step, marks.set(key, name));
  };
  if (!typing) {
    const item = ids.map(partsOfKey).find(Boolean);
    if (item) {
      mark(item.step, `${item.path}#${item.at}`, 'mm-used');
    }
    return marked;
  }
  const name = nameAtCaret(typing);
  if (name) {
    for (const place of definitionsOf(sheet).get(name) ?? []) {
      mark(place.step, markKey(place.path, place.at), 'mm-defined');
    }
    for (const place of usesOf(sheet, name)) {
      mark(place.step, markKey(place.path, place.at), 'mm-used');
    }
  }
  return marked;
}

/** What is wrong with a card or a step, by its id: the first finding of it that is no hint. */
export function problemsIn(findings: readonly SheetFinding[]): ReadonlyMap<string, string> {
  const problems = new Map<string, string>();
  for (const { element, message } of findings) {
    if (element && !problems.has(element) && !message.startsWith('Hint:')) {
      problems.set(element, message);
    }
  }
  return problems;
}
