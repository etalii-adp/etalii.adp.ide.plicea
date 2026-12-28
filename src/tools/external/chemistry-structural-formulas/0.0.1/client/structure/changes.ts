/* How the canvas changes a formula: each change is one operation on its structure as it is by now, one step of Undo, which
   asks for its atoms and bonds by what they are called there. */
import { type Named, idsOf, pickedOf } from '../../../../../../core/client/portal/tool/kit';
import type { Structure } from '../../format/model';
import type { FormulaShown } from '../opened';
import { edited, saidOf } from '../../format/shared';

/** Changes a formula by an operation on its structure, and selects what that answers, or what is kept. */
export const changesOf =
  ({ change, host, item, locked, picked }: Pick<FormulaShown, 'change' | 'host' | 'item' | 'locked' | 'picked'>) =>
  (operation: (structure: Structure, named: Named) => unknown, keep = picked): void => {
    if (locked) {
      return;
    }
    let made: unknown;
    let kept = '';
    void change(
      (box, named) => {
        kept = pickedOf(idsOf(keep).flatMap(key => named.at(key) ?? []));
        const done = edited(box.text, structure => operation(structure, named));
        made = done.made;
        box.text = done.text;
      },
      () => (typeof made === 'string' ? made : kept),
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };
