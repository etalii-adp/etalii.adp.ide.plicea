/* A designer of sheets of mathematics as a tool of the page: the editor of its files, and what the Toolbox, Select All
   and Delete do to a sheet. */
import type { SheetForm, SheetShown, TextBox } from './form';
import { saidOf, stepKey } from './names';
import { typingIn } from './typing-in';
import { severalOf, sheetOf } from './properties';
import { type VNode, h } from 'preact';
import { addCard, besideAll, removed, stepOf, withFormula } from '../../public';
import { type Tool, type ToolboxGroup, toolBy } from '../../../../../../core/client/common/tool/kit';

/* a file with an entry of the Toolbox added: at the end of the step that is selected alone, else on a new card; with the
   step it is in */
function withAdded(
  form: SheetForm,
  text: string,
  { entry, at, picked }: { entry: string | undefined; at?: { x: number; y: number } | undefined; picked: string },
): { text: string; step: string | undefined } {
  const items = form.itemsOfEntry(entry);
  let step: string | undefined;
  const changed = form.edited(text, sheet => {
    const one = stepOf(sheet, stepKey(picked.split(' ')[0] ?? ''));
    if (one && items) {
      step = one.step.id;
      return withFormula(sheet, step, [...one.step.formula, ...items]);
    }
    const added = addCard(sheet, at ? { x: at.x, y: at.y } : besideAll(sheet), [items ?? []]);
    step = added.steps[0];
    return added.sheet;
  });
  return { text: changed, step };
}

/** A designer of sheets of one form, drawn with its template and with the groups its Toolbox offers. */
export const sheetTool = (form: SheetForm, { Sheet, groups: offered, search }: SheetTemplate): Tool =>
  toolBy(host => {
    const groups = offered();
    return host.shell.editor<TextBox>({
      text: true,
      View: given =>
        h(Sheet, {
          ...given,
          groups,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }) as VNode,
      empty: () => ({ text: form.newFile() }),
      onto: 'the sheet',
      ways: form.ways,
      offers: groups,
      search,
      /* an entry that is double-clicked or dropped goes to the caret of the formula being typed, where one is */
      add: (box, { entry, at, picked, item }) => {
        if (typingIn.get(item.id)?.(entry)) {
          return picked;
        }
        try {
          const added = withAdded(form, box.text, { entry, at, picked });
          box.text = added.text;
          return added.step ?? picked;
        } catch (error) {
          host.problems.failed(item, saidOf(error));
          return picked;
        }
      },
      selection: {
        all: doc => form.read(doc.text).sheet.cards.map(card => card.id),
        remove: (box, elements) => {
          box.text = form.edited(box.text, sheet => removed(sheet, elements.map(stepKey)));
        },
        several: (doc, elements, sheets) => severalOf(form, doc, elements, sheets),
      },
      sheet: (doc, element, sheets) => sheetOf(form, doc, element, sheets),
    });
  });

/** What a designer draws its sheets and its Toolbox with. */
export interface SheetTemplate {
  readonly Sheet: (props: SheetShown) => VNode;
  readonly groups: () => readonly ToolboxGroup[];
  /* what the search of the Toolbox says it looks for */
  readonly search: string;
}
