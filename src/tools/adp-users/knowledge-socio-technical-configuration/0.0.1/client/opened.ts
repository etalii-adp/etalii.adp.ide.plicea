/* What a socio-technical configuration offers in the Toolbox, and the way it is worked in. */
import {
  type Point,
  type Shown,
  type Together,
  type Tool,
  type ToolboxEntry,
  type ToolboxGroup,
  selectEntry,
  togetherOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import type { ConfigDocument } from '../document';
import { newEmptyFile } from '../disk/starter';
import { addElement, addRing, addSegment, addTopic, firstPlace, removeElements } from '../format/operations';
import { elementsOf, isPlace, placeOf, ringOfPlace } from '../format/parts';
import { followElements } from './follow';
import { hitAt, laidOut } from './layout';
import { lookingAt } from './looking';
import { sheetOf } from './sheets';

/* the one way to work on the configuration: select, drag and drop */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry(
        'Click an element, a wheel or a bridge to select it, drag a wheel by the name of its topic, drag an element to another wheel to let that topic share it or to another segment to move it, and double-click a wheel to zoom onto it',
      ),
    ],
  },
];

const OFFERS: readonly ToolboxEntry[] = [
  { id: 'topic', label: 'Topic', icon: 'socio-technical', color: 'accent' },
  { id: 'element', label: 'Element', icon: 'plus', color: 'blue' },
  { id: 'ring', label: 'Ring', icon: 'layers', color: 'purple' },
  { id: 'segment', label: 'Segment', icon: 'pie', color: 'orange' },
];

/** Where a new element goes: the topic and the place it was dropped on, and otherwise those of what is marked or of
    the last click in a wheel; the first place where there is none. */
export function whereFor(
  doc: ConfigDocument,
  item: string,
  { at, picked }: { at?: Point | undefined; picked: string },
): { topics: string[]; place: string | undefined } {
  const looking = lookingAt(item);
  const hit = at ? hitAt(laidOut(doc, looking.hidden), at) : undefined;
  const marked = placeOf(picked);
  const element = marked?.what === 'e' ? doc.elements[marked.at] : undefined;
  const clicked = looking.clicked;
  const topic =
    doc.topics[hit?.topic ?? (marked?.what === 't' ? marked.at : (clicked?.topic ?? -1))]?.id ??
    (doc.topics.length === 1 ? doc.topics[0]?.id : undefined);
  const segment = marked?.what === 's' ? doc.segments[marked.at]?.id : undefined;
  const place = [hit?.place, segment, element?.in, clicked?.place].find(id => id !== undefined && isPlace(doc, id));
  return { topics: element && !hit ? [...element.topics] : topic ? [topic] : [], place: place ?? firstPlace(doc) };
}
/** Adds what the Toolbox offers: where it was dropped, and otherwise where it belongs. */
export function addOffered(
  doc: ConfigDocument,
  { entry, at, picked, item }: { entry: string; at?: Point | undefined; picked: string; item: string },
): string {
  const marked = placeOf(picked);
  if (entry === 'topic') {
    return addTopic(doc);
  }
  if (entry === 'ring') {
    return addRing(doc, undefined, marked?.what === 'r' ? marked.at + 1 : undefined);
  }
  const where = whereFor(doc, item, { at, picked });
  if (entry === 'segment') {
    const ring =
      marked?.what === 'r'
        ? doc.rings[marked.at]
        : where.place === undefined
          ? undefined
          : ringOfPlace(doc, where.place);
    const into = ring ? doc.rings.findIndex(one => one.id === ring.id) : doc.rings.length - 1;
    return into < 0 ? '' : addSegment(doc, into);
  }
  /* an element needs a topic to rest in and a ring to be in: a configuration without gets them */
  if (!doc.rings.length) {
    addRing(doc);
  }
  if (!doc.topics.length) {
    addTopic(doc);
  }
  const topics = where.topics.length ? where.topics : doc.topics.slice(0, 1).map(topic => topic.id);
  return addElement(doc, { in: where.place ?? firstPlace(doc) ?? '', topics });
}

/** What the page of a configuration is handed to show. */
export type ConfigShown = Shown<ConfigDocument> & { together?: Together | undefined };
/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ Configuration }: { Configuration: (props: ConfigShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ConfigDocument>({
      View: given => Configuration({ ...given, together: togetherOf(host, given.item) }),
      empty: newEmptyFile,
      notes: true,
      follow: followElements,
      offers: [{ title: 'Socio-technical configuration', entries: OFFERS }],
      ways: WAYS,
      selection: {
        all: doc => elementsOf(doc).filter(element => element.startsWith('e.')),
        remove: (doc, elements) => void removeElements(doc, elements),
      },
      add: (doc, adding) => addOffered(doc, { ...adding, item: adding.item.id }),
      sheet: (doc, element, sheets) => sheetOf(doc, element, { ...sheets, host }),
    }),
  );
