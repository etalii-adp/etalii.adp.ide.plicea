/* Starts the wizard: its state, its steps and what it asks of the program. */
import { readyWizard } from './start/wizard-told';
import { makeWizardPicks } from './start/wizard-picks';
import { makeWizardChoices } from './start/wizard-choices';
import { makeWizardView } from './start/wizard-view';
import { startWizardTurns } from './start/wizard-turns';

/* Starts the wizard. What it asks is read from the storage. */
export async function start(): Promise<void> {
  const wizardTold = await readyWizard();
  const wizardPicks = makeWizardPicks(wizardTold);
  const wizardChoices = makeWizardChoices(wizardTold, wizardPicks);
  const wizardView = makeWizardView(wizardTold, wizardPicks, wizardChoices);
  startWizardTurns(wizardTold, wizardPicks, wizardView);
}
