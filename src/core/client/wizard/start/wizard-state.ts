/* What the wizard was told so far, and how far it is. */
import type { KeptEntry } from '../wizard-answers';
import type { Restored } from '../restored';

/* What the wizard was told so far, and how far it is. */
export interface WizardState {
  step: number;
  reached: number;
  /* what the page shows of a step, and no answer: what is typed to find a choice or a recipe, and the questions and
     the areas that are open */
  sought: string;
  /* what a person typed of what they want to do: it is read for the proposals while the first step shows, and is kept
     nowhere, sent nowhere and gone with the page (etalii.adp spec 127, FR-016) */
  described: string;
  /* the questions for a person who does not know what to type, while they are asked: the one that is asked and what
     was answered. Like the description, it is of the open page only. */
  helping: { at: number; said: Record<string, string[]> } | null;
  busy: boolean;
  /* what the storage refused the name for, until another name is typed */
  refused: string;
  /* whether a name was asked for and not given: an empty name is said to be missing only then */
  pressed: boolean;
  /* the repository the project is made in where it is one already, and its remotes (spec 106, FR-003), for the name,
     the path and the workspace it was asked for */
  existing: { folder: string; remotes: Array<{ name: string; address: string }> } | null;
  existingFor: string;
  /* the answer that is on its way, which a project that is made waits for */
  asking: Promise<void>;
  /* It is asked on every step, a short pause after the name, the location or the workspace changed (spec 125,
     FR-023), once it is said what is being built and under which name. */
  pause: ReturnType<typeof setTimeout> | undefined;
  entry: KeptEntry;
  waiting: Restored | undefined;
  /* how many things that were kept are no longer offered, said on the step that was gone on with */
  gone: number;
  saysGone: boolean;
  /* whether the project was made: what was left is then no longer to go on with */
  made: boolean;
  /* the step that shows, to tell when another one does */
  shows: number;
}
