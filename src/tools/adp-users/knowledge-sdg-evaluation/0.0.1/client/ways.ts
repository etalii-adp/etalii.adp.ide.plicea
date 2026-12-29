/* The ways an SDG evaluation is worked in, as the Toolbox offers them: selecting, and saying what a passage does for a
   target, that a target has no connection, or how two targets work on each other. */
import { SELECT, type ToolboxGroup, type Sheets, selectEntry } from '../../../../../core/client/portal/tool/kit';
import { nonEmpty } from '../../../../../core/platform/present';
import type { Direction } from '../document';
import { DIRECTIONS } from '../disk/values';

/** Who changes an evaluation: the name a person takes part in a collaboration by, and otherwise who is signed in. */
export const whoOf = ({ host, item }: Pick<Sheets<unknown>, 'host' | 'item'>): string =>
  nonEmpty(host.collaboration.presence(item)?.me.name) ?? host.shell.me();

export const NO_CONNECTION = 'none';
export const TENSION = 'tension';
/** The icon and the colour of what a passage does, the same in every view, the Toolbox and the Properties. */
export const SIGNS: Readonly<Record<Direction, { readonly icon: string; readonly colour: string }>> = {
  for: { icon: 'up', colour: 'green' },
  against: { icon: 'down', colour: 'red' },
  named: { icon: 'quote', colour: 'muted' },
};

export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry(
        'Click a passage, a verdict, a target or a goal to select it, Shift-click to add to the selection, and drag from the dot beside a passage to a target to say what it does',
      ),
    ],
  },
  {
    title: 'What a Passage Does',
    entries: [
      {
        id: 'for',
        label: 'Advances',
        ...SIGNS.for,
        key: 'A',
        hint: 'In the Mapping, click where a passage advances a target. In the Ring, drag from the passage to the target. In the Document, select the words first',
      },
      {
        id: 'against',
        label: 'Works Against',
        ...SIGNS.against,
        key: 'W',
        hint: 'In the Mapping, click where a passage works against a target. In the Ring, drag from the passage to the target',
      },
      {
        id: 'named',
        label: 'Only Named',
        ...SIGNS.named,
        key: 'N',
        hint: 'In the Mapping, click where a passage only mentions a target, and nothing follows from it. In the Ring, drag from the passage to the target',
      },
    ],
  },
  {
    title: 'Targets',
    entries: [
      {
        id: NO_CONNECTION,
        label: 'No Connection',
        icon: 'x',
        colour: 'muted',
        key: 'C',
        hint: 'Click the targets the document has nothing to do with, so that they are told apart from those nobody weighed yet',
      },
      {
        id: TENSION,
        label: 'Tension or Help',
        icon: 'relation',
        colour: 'purple',
        key: 'T',
        hint: 'In the Ring, drag from one target to another to say how they work on each other in this document',
      },
    ],
  },
];
/** What a passage does, where the way that is chosen says that. */
export const directionOf = (way: string | undefined): Direction | undefined => DIRECTIONS.find(one => one === way);
export { SELECT };

/* what the legend says of each colour and line */
export const LEGEND: ReadonlyArray<readonly [look: string, says: string]> = [
  ['for', 'Advances'],
  ['against', 'Works against'],
  ['named', 'Only named'],
  ['none', 'No connection'],
  ['open', 'Not weighed'],
  ['proposed', 'Proposed'],
  ['for', 'Strong: in full'],
  ['for part', 'Pale: in part'],
];
