/* What a values compass offers in the Toolbox, and the ways it is worked in. */
import {
  type Shown,
  type Together,
  type Tool,
  type ToolboxGroup,
  relationWays,
  togetherOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { CompassDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { addValue, elementsOf, placeOf, removeElements } from '../format/operations';
import { SHEETS } from './sheets';
import { followElements } from './follow';
import { laidOut, placeNear } from './layout';
import { standingsOf } from '../format/standing';

/* the ways to work on the compass: select, or draw comparisons */
export const WAYS = relationWays(
  'Click a value or an arrow to select it, Shift-click to add to the selection, drag over the empty compass to select with a frame, and drag a value to give it another direction',
  'Drag from a value to one that matters more; let go on the empty compass to make a new value there',
);

/* names to start from: what many people name when they are asked, and no list of what a person should value */
const COMMON = [
  'Honesty',
  'Freedom',
  'Care',
  'Courage',
  'Fairness',
  'Loyalty',
  'Respect',
  'Curiosity',
  'Creativity',
  'Security',
  'Family',
  'Friendship',
  'Health',
  'Independence',
  'Patience',
  'Responsibility',
  'Simplicity',
  'Trust',
] as const;
const NAMED = 'named:';
const OFFERS: readonly ToolboxGroup[] = [
  { title: 'Values compass', entries: [{ id: 'value', label: 'Value', icon: 'compass', colour: 'purple' }] },
  {
    title: 'Common Values',
    entries: COMMON.map(name => ({ id: NAMED + name, label: name, icon: 'compass', colour: 'slate' })),
  },
];

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  Compass,
}: {
  Compass: (props: Shown<CompassDocument> & { together?: Together | undefined }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<CompassDocument>({
      View: given => Compass({ ...given, together: togetherOf(host, given.item) }),
      empty: newEmptyFile,
      notes: true,
      follow: followElements,
      offers: OFFERS,
      ways: WAYS,
      selection: {
        all: doc => elementsOf(doc).filter(element => element.startsWith('v.')),
        remove: (doc, elements) => void removeElements(doc, elements),
      },
      /* a value goes in the direction it was dropped in, and otherwise after the one that is marked or after every one */
      add: (doc, { entry, at, picked }) => {
        const name = entry.startsWith(NAMED) ? entry.slice(NAMED.length) : undefined;
        if (at && doc.values.length) {
          const { middle } = laidOut(doc, standingsOf(doc));
          return addValue(doc, name, placeNear({ x: at.x - middle.x, y: at.y - middle.y }, doc.values.length + 1));
        }
        const marked = placeOf(picked);
        return addValue(doc, name, marked?.what === 'v' ? marked.at + 1 : undefined);
      },
      sheet: (doc, element, sheets) => {
        const place = placeOf(element);
        return place ? SHEETS[place.what](doc, place.at, element, sheets) : null;
      },
    }),
  );
