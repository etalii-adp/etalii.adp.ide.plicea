/* What the designer, its Properties and its Toolbox change of an OWL ontology: each a change made on its triples
   (model/edit.ts) and written into the text of its file as one command, which Undo takes back. A change the ontology
   cannot take, as while its text is no Turtle, is said in the Problems, and nothing is written. */
import type { Item, Shown, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { Editing } from '../format/entities';
import type { OwlBox } from './shared';

/** Makes a change of the text of a box; false, with why in the Problems, where it cannot be made. */
export function remade(host: ToolHost, item: Item, box: OwlBox, make: (editing: Editing) => void): boolean {
  try {
    const editing = new Editing(box.text);
    make(editing);
    box.text = editing.text();
    return true;
  } catch (error) {
    host.problems.failed(item, (error as Error).message);
    return false;
  }
}

/** Changes the ontology as one command, and marks what pick says once it is made. */
export const changed = (
  host: ToolHost,
  item: Item,
  change: Shown<OwlBox>['change'],
  make: (editing: Editing) => void,
  pick?: string | (() => string),
): Promise<void> => change(box => void remade(host, item, box, make), pick);
