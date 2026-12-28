/* What failed of what a person did, said where the page lists what is wrong: as an error in the Problems tool window
   (ide-problems), of the item it is about or of the project, with the step that takes it again where there is one
   (Peter, 2026-12-13: every error a person should act on shows in the Problems). A page that shows no Problems, as
   the Projects page, says it in a notice. A confirmation, a hint, and a refusal of one value typed in stay notices
   (popups.ts toast); test/unit/toasts.test.ts holds every notice of the pages to what it says. */
import type { FailedStep, Item } from '../../contract/types';
import { toast } from '../dialogs/popups';
import { problemsPart } from './window/given-parts';

/* Tells a person that something failed: in Problems where the failure belongs there, and in a toast otherwise. */
export function failed(message: string, step?: FailedStep, item?: Item): void {
  if (!problemsPart().failed(message, item, step)) {
    toast(message, step?.label, step?.run);
  }
}
