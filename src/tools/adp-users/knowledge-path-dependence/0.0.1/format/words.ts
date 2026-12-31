/* How what happened at a door and what the values say of it are told, to a person and to the agent alike, and the icon
   of each, which are icons of Plicea (ide-symbols). */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { PathDocument, PathHappened } from '../document';
import type { Verdict, Worked } from './route';
import { stepNamed } from './operations';

/* what happened at a door: how it is told, and the door it is drawn as */
export const DOORS: Readonly<Record<PathHappened, { readonly label: string; readonly icon: string }>> = {
  taken: { label: 'Became the main path', icon: 'door-wide' },
  opened: { label: 'Opened', icon: 'door-open' },
  ajar: { label: 'Opened a little', icon: 'door-ajar' },
  shut: { label: 'Never opened', icon: 'door-shut' },
  untried: { label: 'Nobody tried it', icon: 'door-untried' },
  unknown: { label: 'Not known yet', icon: 'door-unknown' },
};
/* what the values say of a door */
export const VERDICTS: Readonly<Record<Verdict, string>> = {
  main: 'The main path goes here',
  opens: 'It opens, beside the main path',
  ajar: 'It opens a little',
  shut: 'It stays shut',
};

/** Where the main path goes, in a sentence. */
export function mainSaid(doc: DeepReadonly<PathDocument>, { mainSteps, turn }: Worked): string {
  const steps = [...mainSteps];
  if (steps.length < 2) {
    return 'No main path yet';
  }
  if (!turn) {
    return `The main path leads to ${stepNamed(doc, steps[steps.length - 1] ?? '')}`;
  }
  const takes = doc.ways.find(way => way.id === turn.takes);
  const taken = doc.ways.find(way => way.id === turn.taken);
  const [at, was] = [stepNamed(doc, turn.step), stepNamed(doc, taken?.to ?? '')];
  return takes
    ? `At ${at} the main path would turn to ${stepNamed(doc, takes.to)}, not to ${was}`
    : `The main path would end at ${at}: no door opens there`;
}
