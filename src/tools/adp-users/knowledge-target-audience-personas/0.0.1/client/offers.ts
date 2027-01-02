/* What a target audience personas diagram offers in the Toolbox, the ways it is worked in, and what adding one of them
   does. An opinion is a line between two things, so one that is dropped finds the two it belongs to, and makes what is
   missing. */
import {
  type DeepReadonly,
  type Point,
  RELATION,
  type ToolboxEntry,
  type ToolboxGroup,
  idsOf,
  selectEntry,
} from '../../../../../core/client/portal/tool/kit';
import type { PersonasDocument } from '../document';
import { ICONS } from '../disk/values';
import { addJoined, addPersona, addTopic, join, opinionAt, placeIn } from '../format/operations';
import { PERSONA_BOX, TOPIC_BOX, type Size } from '../format/places';
import { laidOut } from './layout';

/* the ways to work on the diagram: select and move, or draw opinions */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry(
        'Click a topic, a persona or an opinion to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag what is selected to move it',
      ),
      {
        id: RELATION,
        label: 'Draw an opinion',
        icon: 'relation',
        color: 'accent',
        key: 'R',
        hint: 'Drag from a persona to a topic, or the other way about; let go on the empty diagram to add a new one there',
      },
    ],
  },
];
/** How an arrow key moves what is selected. */
export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export const OFFERS: readonly ToolboxEntry[] = [
  { id: 'topic', label: 'Topic', icon: ICONS.topic, color: 'blue' },
  { id: 'persona', label: 'Persona', icon: ICONS.persona, color: 'purple' },
  { id: 'opinion', label: 'Opinion', icon: ICONS.opinion, color: 'green' },
];

type Diagram = DeepReadonly<PersonasDocument>;
/** The top left corner of a box that has its middle at a place. */
export const cornerFor = (place: Point, { width, height }: Size): Point => ({
  x: Math.round(place.x - width / 2),
  y: Math.round(place.y - height / 2),
});
const farFrom = (place: Point, one: Point, { width, height }: Size): number =>
  Math.hypot(one.x + width / 2 - place.x, one.y + height / 2 - place.y);

/* the persona and the topic without an opinion between them that a place is nearest to, among those that may be */
function pairNear(doc: Diagram, place: Point, persona: number, topic: number): readonly [number, number] | undefined {
  let found: readonly [number, number] | undefined;
  let nearest = Infinity;
  doc.personas.forEach((one, p) => {
    doc.topics.forEach((other, t) => {
      const may = (persona < 0 || persona === p) && (topic < 0 || topic === t);
      const far = farFrom(place, one, PERSONA_BOX) + farFrom(place, other, TOPIC_BOX);
      if (may && far < nearest && opinionAt(doc, one.id, other.id) < 0) {
        [found, nearest] = [[p, t], far];
      }
    });
  });
  return found;
}
/* adds an opinion near a place, of the persona or on the topic that is marked where one is; without two that can be
   joined, what is missing is added with it */
function addOpinion(doc: PersonasDocument, place: Point | undefined, picked: readonly string[]): string {
  const marked = (what: 'p' | 't'): number => Math.max(-1, ...picked.map(one => placeIn(what, one)));
  const [persona, topic] = place ? [-1, -1] : [marked('p'), marked('t')];
  const pair = pairNear(doc, place ?? { x: 0, y: 0 }, persona, topic);
  if (pair) {
    return join(doc, `p.${pair[0]}`, `t.${pair[1]}`);
  }
  if (persona >= 0) {
    addJoined(doc, `p.${persona}`);
  } else {
    const at = topic >= 0 ? topic : doc.topics.length - 1;
    const on =
      at >= 0
        ? `t.${at}`
        : doc.personas.length
          ? `p.${doc.personas.length - 1}`
          : addTopic(doc, place ? cornerFor(place, TOPIC_BOX) : { x: 308, y: 20 });
    addJoined(doc, on);
  }
  return `o.${doc.opinions.length - 1}`;
}
/* under everything of a sort, where nothing says where it goes */
const under = (list: readonly Point[], { height }: Size, first: Point): Point => {
  const last = list.at(-1);
  return last ? { x: last.x, y: last.y + height + 40 } : first;
};
/** Adds what the Toolbox offers: where it was dropped, and otherwise where it belongs. */
export function addOffered(
  doc: PersonasDocument,
  { entry, at, picked }: { entry: string; at?: Point | undefined; picked: string },
): string {
  const place = at && laidOut(doc).inDocument(at);
  if (entry === 'opinion') {
    return addOpinion(doc, place, idsOf(picked));
  }
  return entry === 'topic'
    ? addTopic(doc, place ? cornerFor(place, TOPIC_BOX) : under(doc.topics, TOPIC_BOX, { x: 308, y: 20 }))
    : addPersona(doc, place ? cornerFor(place, PERSONA_BOX) : under(doc.personas, PERSONA_BOX, { x: 0, y: 0 }));
}
