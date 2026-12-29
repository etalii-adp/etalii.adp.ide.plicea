/* What a calendar offers in the Toolbox and shows in the Properties, and what is selected of it. */
import {
  type Shown,
  type Together,
  type Tool,
  type ToolboxEntry,
  togetherOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { CalendarDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { DAY } from '../disk/days';
import { addEntry, removeEntries } from '../format/operations';
import { matches } from '../format/search';
import { followEntries } from './follow';
import { placeAt } from './handling/places';
import { lookOf, nextFree } from './looking';
import { weekStart } from './settings';
import { severalOf, sheetOf } from './sheet/sheet';

const OFFERS: readonly ToolboxEntry[] = [
  { id: 'entry', label: 'Entry', icon: 'calendar', colour: 'blue' },
  { id: 'entire', label: 'Entire Day Entry', icon: 'flag', colour: 'teal' },
  { id: 'recurring', label: 'Recurring Entry', icon: 'cycle', colour: 'purple' },
];

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  Calendar,
}: {
  Calendar: (
    props: Shown<CalendarDocument> & {
      together?: Together | undefined;
      searched: (doc: object, words: string) => void;
    },
  ) => VNode;
}): Tool =>
  toolBy(host => {
    /* what a document that is drawn is searched for, so that Select All takes nothing that does not show */
    const words = new WeakMap<object, string>();
    return host.shell.editor<CalendarDocument>({
      View: given =>
        Calendar({
          ...given,
          together: togetherOf(host, given.item),
          searched: (doc, said) => void words.set(doc, said),
        }),
      empty: newEmptyFile,
      follow: followEntries,
      onto: 'the calendar',
      offers: [{ title: 'Calendar', entries: OFFERS }],
      selection: {
        all: doc => doc.entries.filter(entry => matches(entry, words.get(doc) ?? '')).map(entry => entry.id),
        remove: removeEntries,
        several: severalOf,
      },
      add: (doc, { entry, dropped, item }) => {
        const at = dropped && placeAt(dropped);
        const look = lookOf(host, item.id);
        const start = !at
          ? nextFree(look, weekStart(host))
          : at.day * DAY + (at.minute === undefined ? 9 * 60 : Math.floor(at.minute / 30) * 30);
        if (entry === 'entire' || at?.strip) {
          const day = Math.floor(start / DAY) * DAY;
          return addEntry(doc, {
            start: day,
            end: day + DAY,
            entire: true,
            ...(entry === 'recurring' ? { repeats: 'weekly' } : {}),
          });
        }
        return addEntry(doc, {
          start,
          end: start + 60,
          entire: false,
          ...(entry === 'recurring' ? { repeats: 'weekly' } : {}),
        });
      },
      sheet: (doc, element, sheets) => sheetOf(host, doc, element, sheets),
    });
  });
