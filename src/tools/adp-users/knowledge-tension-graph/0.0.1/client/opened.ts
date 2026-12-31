/* What a tension graph offers in the Toolbox, and the ways it is worked in. */
import {
  type Shown,
  type Together,
  type Tool,
  type ToolboxEntry,
  relationWays,
  togetherOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { TensionDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { addParty, addValue, elementsOf, placeOf, removeElements } from '../format/operations';
import { SHEETS } from './sheets';
import { followElements } from './follow';
import { laidOut, spokeNear } from './layout';

/* the ways to work on the wheel: select, or draw wishes and influences */
export const WAYS = relationWays(
  'Click a name, a line or a bar to select it, Shift-click to add to the selection, drag over the empty graph to select with a frame, drag a knob along its spoke to set a value, and drag a value to another place round the wheel',
  'Drag from a party to a value to say what it wishes of it, or from one value to another to say that the second follows from the first; let go on the empty graph to make a new value there',
);
/* how far an arrow key moves what is selected along its spoke */
export const ARROWS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };

const OFFERS: readonly ToolboxEntry[] = [
  { id: 'value', label: 'Value', icon: 'target', colour: 'blue' },
  { id: 'party', label: 'Party', icon: 'user', colour: 'orange' },
  { id: 'need', label: 'Need of the Situation', icon: 'flag', colour: 'purple' },
];

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  Tension,
}: {
  Tension: (props: Shown<TensionDocument> & { together?: Together | undefined }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<TensionDocument>({
      View: given => Tension({ ...given, together: togetherOf(host, given.item) }),
      empty: newEmptyFile,
      notes: true,
      follow: followElements,
      offers: [{ title: 'Tension graph', entries: OFFERS }],
      ways: WAYS,
      selection: {
        /* an attempt is no part of the wheel, so that Select All and Delete take no attempt away */
        all: doc => elementsOf(doc).filter(element => !element.startsWith('a.')),
        remove: (doc, elements) => void removeElements(doc, elements),
      },
      /* A value goes where it was dropped round the wheel, and otherwise after the one that is marked or after every
         one. A party finds its own place, by what it wishes. */
      add: (doc, { entry, at, picked }) => {
        if (entry !== 'value') {
          return addParty(doc, entry === 'need');
        }
        if (at && doc.values.length) {
          const { middle } = laidOut(doc);
          return addValue(
            doc,
            undefined,
            spokeNear(Math.atan2(at.y - middle.y, at.x - middle.x), doc.values.length + 1),
          );
        }
        const marked = placeOf(picked);
        return addValue(doc, undefined, marked?.what === 'v' ? marked.at + 1 : undefined);
      },
      sheet: (doc, element, sheets) => {
        const place = placeOf(element);
        return place ? SHEETS[place.what](doc, place.at, element, sheets) : null;
      },
    }),
  );
