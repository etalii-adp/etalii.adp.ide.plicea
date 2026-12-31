/* How a timeline is shared by a collaboration (spec 102): its elements and connections, each an object of its own
   (objects.ts), and its file, which is YAML, as what a guest's page reads. Nothing here reads a disk, draws, or knows a
   network. */
import type { Sharing } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { isTimeline, TIMELINE_LINES, timelineDocOf, timelineSharedOf, type TimelineObject } from './objects';
import { needsIds } from '../../format/operations';
import type { TimelineDocument } from '../../document';
import { form as disk } from '../../disk/disk';
import { sharedWithNotes } from '../../../../../../core/platform/service/notes/collaborate';

export const form: Sharing = sharedWithNotes(kit =>
  kit.jsonForm<TimelineDocument, TimelineObject>({
    kind: 'knowledge-timeline',
    fileKind: 'adp/knowledge-timeline@0.0.1',
    called: 'timeline',
    lines: TIMELINE_LINES,
    isDocument: isTimeline,
    empty: () => ({ timeline: 1, elements: [], connections: [] }),
    sharedOf: (doc, before) => timelineSharedOf(kit.ordersOf, doc, before),
    docOf: timelineDocOf,
    rewrite: needsIds,
    wrong: 'A timeline has elements.',
    text: disk.text,
  }),
);
