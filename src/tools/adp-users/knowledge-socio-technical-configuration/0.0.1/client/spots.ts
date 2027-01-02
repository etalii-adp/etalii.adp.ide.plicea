/* Where a part of a socio-technical configuration stands on the plane, for the field it is named in and for what the
   others who share the configuration marked. */
import type { Point } from '../../../../../core/client/portal/tool/kit';
import { placeOf } from '../format/parts';
import { TAU, pointAt } from './layout';
import type { ConfigDrawn, ConfigState } from './use-config';

/** Where a part stands on the plane: the name of a topic above its wheel, an element or a segment in the wheel that was
    clicked last, or in the first that has it, and a ring at the top of that wheel. */
export function spotOf(
  { state, drawn }: { state: Pick<ConfigState, 'looking'>; drawn: ConfigDrawn },
  element: string,
): Point | undefined {
  const { doc, laid } = drawn;
  const place = placeOf(element);
  if (!place) {
    return undefined;
  }
  if (place.what === 't') {
    const center = laid.centers[place.at];
    return center && { x: center.x, y: center.y - laid.radius - 30 };
  }
  const one = place.what === 'e' ? doc.elements[place.at] : undefined;
  const clicked = state.looking.clicked?.topic ?? -1;
  const wheel = one
    ? one.topics.includes(doc.topics[clicked]?.id ?? '')
      ? clicked
      : doc.topics.findIndex(topic => one.topics.includes(topic.id))
    : Math.max(clicked, 0);
  const center = laid.centers[wheel];
  const id = one?.in ?? (place.what === 's' ? doc.segments[place.at]?.id : doc.rings[place.at]?.id);
  const band = laid.bands.find(each => each.ring === id || each.segments.some(segment => segment.id === id));
  if (!center || !band) {
    return center;
  }
  const k = band.segments.findIndex(segment => segment.id === id);
  if (band.disc) {
    return center;
  }
  if (k < 0) {
    const beside = doc.elements.filter(
      other => other.in === band.ring && other.topics.includes(doc.topics[wheel]?.id ?? ''),
    );
    const nth = one
      ? Math.max(
          0,
          beside.findIndex(other => other.id === one.id),
        )
      : 0;
    const off = pointAt((band.inner + band.outer) / 2, (nth * TAU) / Math.max(beside.length, 1));
    return { x: center.x + off.x, y: center.y + off.y };
  }
  const off = pointAt(one ? (band.inner + band.outer) / 2 : band.outer - 9, ((k + 0.5) * TAU) / band.segments.length);
  return { x: center.x + off.x, y: center.y + off.y };
}
