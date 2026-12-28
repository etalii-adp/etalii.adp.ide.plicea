/* How the page of a report changes it: each change is one operation on the text of the report as it is by now, one step
   of Undo, which asks for its items by what they are called there. */
import { type Named, idsOf, pickedOf } from '../../../../../core/client/portal/tool/kit';
import type { Edited } from '../format/format';
import type { ReportShown } from './opened';
import { saidOf } from './properties';

/** Changes a report by an operation on its text, and selects what that answers, or what is kept where it answers a text
    alone; what a person chose in the meantime stays chosen. */
export const changesOf =
  ({ change, host, item, locked, picked }: ReportShown, chosen: { readonly current: string }, focus: () => void) =>
  (operation: (text: string, named: Named) => string | Edited, keep: string = picked): Promise<void> => {
    if (locked) {
      return Promise.resolve();
    }
    if (window.document.activeElement === window.document.body) {
      focus();
    }
    let keys = '';
    const before = chosen.current;
    return change(
      (box, named) => {
        const kept = idsOf(keep).flatMap(key => named.at(key) ?? []);
        const done = operation(box.text, named);
        box.text = typeof done === 'string' ? done : done.text;
        keys = pickedOf(typeof done === 'string' ? kept : done.keys);
      },
      () => (chosen.current === before ? keys : undefined),
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };
