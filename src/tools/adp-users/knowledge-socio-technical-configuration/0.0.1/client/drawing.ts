/* What is drawn of a socio-technical configuration, worked out before anything is: the parts of every wheel, the
   names in them, and the bridges between the wheels. Choosing something ghosts nothing: it outlines the sections the
   chosen element is in, in every wheel that has it, and those of what two wheels share where a bridge is chosen. */
import type { Point } from '../../../../../core/client/portal/tool/kit';
import { bridgeElement, elementOfId } from '../format/parts';
import { STATE_SAID, counted, placeNamed } from '../format/words';
import type { ConfigGestures } from './handling/gestures';
import { type Band, TAU, arcOf, bridgeLine, pointAt, sectorOf } from './layout';
import type { ConfigShown } from './opened';
import type { ConfigDrawn, ConfigState } from './use-config';

/** What every part of the page is drawn with. */
export interface Drawing {
  readonly shown: ConfigShown;
  readonly state: ConfigState;
  readonly drawn: ConfigDrawn;
  readonly gestures: ConfigGestures;
}
/** A part of a wheel: a segment of a ring that is cut, a ring that is not, or the middle. */
export interface Part {
  readonly key: string;
  readonly look: string;
  readonly style: string;
  /* the outline of a segment, how far the middle reaches, or how far from the middle a ring that is not cut runs */
  readonly d?: string;
  readonly reach?: number;
  readonly ring?: number;
  /* outlined: as the section of what is chosen (at), or dashed as that of what looks like it (at2) */
  readonly lit: string;
}
/** The name of an element in a wheel. */
export interface Label {
  readonly element: string;
  readonly id: string;
  readonly name: string;
  readonly icon: string | undefined;
  readonly look: string;
  readonly title: string;
}
/** What is written in a segment or in the middle: its elements, around a point. */
export interface Cell {
  readonly key: string;
  readonly at: Point;
  readonly width: number;
  readonly disc: boolean;
  readonly labels: readonly Label[];
}
/** The name of a segment or of a ring, at a point of the wheel or, with a line, written along a ring. */
export interface Caption {
  readonly key: string;
  readonly element: string;
  readonly id: string;
  readonly name: string;
  readonly at: Point;
  readonly look: string;
}
/** What is written along a ring that is not cut: an element, or the name of the ring where it has none. */
export interface Curve {
  readonly key: string;
  readonly d: string;
  readonly label: Label;
  /* what the text is pressed into where it is longer than its arc */
  readonly length: number | undefined;
  readonly caption: boolean;
}
export interface Wheel {
  readonly at: number;
  readonly id: string;
  readonly name: string;
  readonly icon: string | undefined;
  readonly center: Point;
  readonly color: string;
  readonly look: string;
  readonly on: boolean;
  readonly parts: readonly Part[];
  readonly rims: readonly number[];
  readonly cells: readonly Cell[];
  readonly captions: readonly Caption[];
  readonly curves: readonly Curve[];
}

/* how much of the color of its topic a ring that is not cut has, in percent: more with every ring outward, and the
   outermost of many, the wider world, the least */
const shareOf = (at: number, count: number): number => (at > 2 && at === count - 1 ? 8 : at > 3 ? 14 : 22 + 8 * at);
/* how wide a letter of a name along a ring is, about */
const LETTER = 6.1;

/** Every wheel as it is drawn. */
export function wheelsOf({ state, drawn }: Pick<Drawing, 'state' | 'drawn'>): Wheel[] {
  const { doc, laid, alive, topics, chosen, alike, pair } = drawn;
  const { selecting, looking, findingOf } = state;
  const paired = new Set(doc.alike.flatMap(one => [one.a, one.b]));
  const shows = doc.elements.map((one, at) => ({ one, at }));
  return doc.topics.map((topic, at) => {
    const center = laid.centers[at] ?? { x: 0, y: 0 };
    const mine = shows.filter(({ one }) => one.topics.includes(topic.id));
    const ghost = topics.has(at) ? '' : ' gh';
    const color = `var(--${topic.color})`;
    const on = selecting.on(`t.${at}`);
    const lit = (place: string): string => {
      const here = mine.filter(({ one }) => one.in === place);
      if (
        (on && looking.clicked?.topic === at && looking.clicked.place === place) ||
        (pair.includes(topic.id) && here.some(({ one }) => pair.every(id => one.topics.includes(id)))) ||
        here.some(({ one }) => chosen.has(one.id))
      ) {
        return ' at';
      }
      return here.some(({ one }) => alike.has(one.id)) ? ' at2' : '';
    };
    const labelOf = ({ one, at: place }: (typeof shows)[number]): Label => {
      const element = `e.${place}`;
      const finding = findingOf.get(element);
      return {
        element,
        id: one.id,
        name: one.name,
        icon: one.icon,
        look: `${one.state === 'needed' ? ' need' : one.state === 'strained' ? ' strain' : ''}${one.topics.length > 1 ? ' sh' : ''}${chosen.has(one.id) ? ' on' : alike.has(one.id) ? ' on2' : ''}${paired.has(one.id) ? ' lk' : ''}${alive.has(place) && !ghost ? '' : ' gh'}${finding ? ' wrong' : ''}`,
        title:
          finding?.message ??
          `${one.name}: ${placeNamed(doc, one.in)}, ${STATE_SAID[one.state].label.toLowerCase()}${one.topics.length > 1 ? `, shared by ${counted(one.topics.length, 'topic')}` : ''}${one.note ? `. ${one.note}` : ''}`,
      };
    };
    const parts: Part[] = [];
    const cells: Cell[] = [];
    const captions: Caption[] = [];
    const curves: Curve[] = [];
    const rims: number[] = [];
    const shine = (band: Band, place?: string): string =>
      `${selecting.on(`r.${band.at}`) || (place !== undefined && selecting.on(elementOfId(doc, place) ?? '')) ? ' on' : ''}${looking.ghosted.has(place ?? band.ring) || looking.ghosted.has(band.ring) ? ' fa' : ''}`;
    for (const band of laid.bands) {
      const ring = doc.rings[band.at];
      if (band.disc) {
        const glow = lit(band.ring);
        parts.push({
          key: band.ring,
          reach: band.outer,
          look: `stc-part${shine(band)}`,
          style: `fill:color-mix(in srgb,${color} 10%,var(--bg))`,
          lit: glow.trim(),
        });
        const labels = mine.filter(({ one }) => one.in === band.ring).map(labelOf);
        cells.push({ key: band.ring, at: center, width: band.outer * 1.5, disc: true, labels });
        if (!labels.length) {
          captions.push({
            key: band.ring,
            element: `r.${band.at}`,
            id: band.ring,
            name: ring?.name ?? '',
            at: center,
            look: ` disc${ghost}`,
          });
        }
      } else if (band.segments.length) {
        const count = band.segments.length;
        band.segments.forEach((segment, k) => {
          const [from, to] = [(k * TAU) / count, ((k + 1) * TAU) / count];
          const middle = (from + to) / 2;
          const far = (band.inner + band.outer) / 2;
          const [spot, named] = [pointAt(far, middle), pointAt(band.outer - 9, middle)];
          const glow = lit(segment.id);
          parts.push({
            key: segment.id,
            d: sectorOf(band.inner, band.outer, from, to),
            look: `stc-part${shine(band, segment.id)}`,
            style: `fill:color-mix(in srgb,${color} ${k % 2 ? 17 : 9}%,var(--bg))`,
            lit: glow.trim(),
          });
          captions.push({
            key: segment.id,
            element: `s.${segment.at}`,
            id: segment.id,
            name: segment.name,
            at: { x: center.x + named.x, y: center.y + named.y },
            look: `${ghost}${looking.ghosted.has(segment.id) ? ' gh' : ''}${selecting.on(`s.${segment.at}`) ? ' on' : ''}`,
          });
          cells.push({
            key: segment.id,
            at: { x: center.x + spot.x, y: center.y + spot.y },
            width: Math.max(40, Math.min(2 * far * Math.sin(Math.PI / count) - 14, 132)),
            disc: false,
            labels: mine.filter(({ one }) => one.in === segment.id).map(labelOf),
          });
        });
      } else {
        const middle = (band.inner + band.outer) / 2;
        const glow = lit(band.ring);
        parts.push({
          key: band.ring,
          ring: middle,
          look: `stc-band${shine(band)}${glow}`,
          style: `stroke:color-mix(in srgb,${color} ${shareOf(band.at, doc.rings.length)}%,var(--bg));stroke-width:${band.outer - band.inner}`,
          lit: '',
        });
        rims.push(band.inner, band.outer);
        const labels = mine.filter(({ one }) => one.in === band.ring).map(labelOf);
        const named: Label = {
          element: `r.${band.at}`,
          id: band.ring,
          name: ring?.name ?? '',
          icon: undefined,
          look: ` rcap${ghost}${selecting.on(`r.${band.at}`) ? ' on' : ''}`,
          title: `Ring ${ring?.name ?? ''}`,
        };
        const written = labels.length ? labels : [named];
        written.forEach((label, k) => {
          const half = Math.PI / written.length - 0.07;
          const angle = (k * TAU) / written.length;
          const room = (Math.cos(angle) < -0.01 ? middle + 4 : middle - 4) * half * 2;
          curves.push({
            key: `${band.ring}-${label.id}`,
            d: arcOf(center, middle, angle, half),
            label,
            length: label.name.length * LETTER > room ? room : undefined,
            caption: !labels.length,
          });
        });
      }
    }
    return {
      at,
      id: topic.id,
      name: topic.name,
      icon: topic.icon,
      center,
      color,
      look: ghost,
      on,
      parts,
      rims,
      cells,
      captions,
      curves,
    };
  });
}

/** The bridge between two wheels as it is drawn: as wide as what they share, with that number on it. */
export interface Span {
  readonly element: string;
  readonly d: string;
  readonly at: Point;
  readonly count: number;
  readonly on: boolean;
  readonly style: string;
  readonly title: string;
}
/** Every bridge. One is lit where it is chosen, and where it leads from the wheel an element was chosen in to another
    wheel that has that element; an element chosen from no wheel lights every bridge it is shared over. */
export function spansOf({ state, drawn }: Pick<Drawing, 'state' | 'drawn'>): Span[] {
  const { doc, laid, bridges, chosen } = drawn;
  const from = doc.topics[state.looking.clicked?.topic ?? -1]?.id;
  const picked = doc.elements.filter(one => chosen.has(one.id));
  return bridges.flatMap(bridge => {
    const line = bridgeLine(laid, bridge.a, bridge.b);
    const [a, b] = [doc.topics[bridge.a], doc.topics[bridge.b]];
    if (!line || !a || !b) {
      return [];
    }
    const element = bridgeElement(bridge.a, bridge.b);
    const count = bridge.elements.length;
    const on =
      state.selecting.on(element) ||
      picked.some(
        one =>
          one.topics.includes(a.id) &&
          one.topics.includes(b.id) &&
          (from === undefined || !one.topics.includes(from) || from === a.id || from === b.id),
      );
    return [
      {
        element,
        d: line.d,
        at: line.at,
        count,
        on,
        style: `stroke-width:${(1 + count * 1.6).toFixed(1)}${on ? '' : `;opacity:${Math.min(0.5, 0.07 + count * 0.03).toFixed(2)}`}`,
        title: `${a.name} and ${b.name} share ${counted(count, 'element')}`,
      },
    ];
  });
}
