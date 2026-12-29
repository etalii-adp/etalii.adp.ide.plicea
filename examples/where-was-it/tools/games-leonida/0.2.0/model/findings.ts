/* What is wrong with a map: what keeps the tool from reading it, and what a person has to put right. */
import {
  document as documentOf,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
} from '../../../../../core/platform/client/reading';
import { TALL, type ToolDocument, WIDTH } from '../document';
import { askedOf } from './ask';
import { toGame } from './base';
import { frameOf } from './based';
import { stopsOf, whole } from './edits';
import { groundFor } from './ground';
import { isKind, KINDS } from './kinds';
import { apart } from './shapes';
import { TRAVEL, travelBy, tripOf } from './travel';

const at = (value: unknown, path: string): string | undefined =>
  Array.isArray(value) && value.length === 2 && value.every(one => typeof one === 'number' && Number.isFinite(one))
    ? undefined
    : `${path} is not a place, as [400, 250]`;
const part = (more: (held: Record<string, unknown>, path: string) => string | undefined) =>
  list(object((held, path) => first(needed(held.id, `${path}.id`, text), more(held, path))));
const sure = oneOf('seen', 'heard', 'sketch');
/** What keeps the tool from reading a document, or nothing. */
export const readsDocument = documentOf(held =>
  first(
    maybe(held.wide, 'wide', number),
    maybe(held.base, 'base', text),
    maybe(held.origin, 'origin', at),
    maybe(
      held.land,
      'land',
      part((one, path) => first(needed(one.name, `${path}.name`, text), needed(one.shore, `${path}.shore`, list(at)))),
    ),
    maybe(
      held.regions,
      'regions',
      part((one, path) =>
        first(
          needed(one.name, `${path}.name`, text),
          needed(one.at, `${path}.at`, at),
          needed(one.reach, `${path}.reach`, number),
        ),
      ),
    ),
    maybe(
      held.heights,
      'heights',
      part((one, path) =>
        first(
          needed(one.at, `${path}.at`, at),
          needed(one.meters, `${path}.meters`, number),
          needed(one.sure, `${path}.sure`, sure),
        ),
      ),
    ),
    maybe(
      held.places,
      'places',
      part((one, path) =>
        first(
          needed(one.name, `${path}.name`, text),
          needed(one.kind, `${path}.kind`, text),
          needed(one.at, `${path}.at`, at),
          needed(one.sure, `${path}.sure`, sure),
          maybe(one.note, `${path}.note`, text),
          maybe(one.tags, `${path}.tags`, list(text)),
          maybe(one.when, `${path}.when`, oneOf('day', 'night')),
          maybe(one.stars, `${path}.stars`, number),
          maybe(one.tall, `${path}.tall`, number),
          maybe(one.by, `${path}.by`, text),
        ),
      ),
    ),
    maybe(
      held.routes,
      'routes',
      part((one, path) =>
        first(
          needed(one.name, `${path}.name`, text),
          needed(one.by, `${path}.by`, oneOf(...TRAVEL.map(way => way.by))),
          needed(
            one.stops,
            `${path}.stops`,
            list(
              object((stop, where) =>
                first(maybe(stop.place, `${where}.place`, text), maybe(stop.at, `${where}.at`, at)),
              ),
            ),
          ),
        ),
      ),
    ),
    maybe(
      held.questions,
      'questions',
      part((one, path) => first(needed(one.name, `${path}.name`, text), needed(one.ask, `${path}.ask`, text))),
    ),
  ),
);

/** What is wrong with a map that can be read, each in a sentence. */
export function findingsOf(held: Partial<ToolDocument>): string[] {
  const doc = whole(held);
  const out: string[] = [];
  const beside = ([x, y]: readonly [number, number]): boolean => x < 0 || y < 0 || x > WIDTH || y > TALL;
  if (!(doc.wide > 0)) {
    return ['The map has to be more than 0 kilometers wide.'];
  }
  if (doc.base && !doc.origin) {
    out.push('A map with a base map says where its north-west corner is in the game, as origin: [-9700, 9600].');
  }
  /* a place is said as the file says it: in the meters of the game where the map says where it lies there */
  const frame = frameOf(doc);
  const from = frame ? toGame(frame, [0, TALL]) : [0, 0];
  const to = frame ? toGame(frame, [WIDTH, 0]) : [WIDTH, TALL];
  const room = `from [${from.join(', ')}] to [${to.join(', ')}]`;
  for (const land of doc.land) {
    if (land.shore.length < 3) {
      out.push(`The shore of "${land.name}" needs three points or more.`);
    }
  }
  for (const place of doc.places) {
    if (!isKind(place.kind)) {
      out.push(
        `"${place.name}" is of the kind "${String(place.kind)}", which is none of ${KINDS.map(one => one.kind).join(', ')}.`,
      );
    }
    if (beside(place.at)) {
      out.push(`"${place.name}" is beside the map: a place is ${room}.`);
    }
  }
  doc.heights.forEach((height, index) => {
    const other = doc.heights.slice(0, index).find(one => apart(one.at, height.at) < 1);
    if (other && other.meters !== height.meters) {
      out.push(`The ground at [${height.at.join(', ')}] is said to be ${other.meters} m and ${height.meters} m high.`);
    }
  });
  for (const route of doc.routes) {
    for (const { place } of route.stops) {
      if (place && !doc.places.some(one => one.id === place)) {
        out.push(`The route "${route.name}" stops at a place that is gone.`);
      }
    }
    const { gap } = tripOf(groundFor(doc), route.by, stopsOf(doc, route));
    if (gap !== undefined) {
      out.push(
        `The route "${route.name}" cannot go ${travelBy(route.by).name.toLowerCase()} from stop ${gap + 1} to stop ${gap + 2}.`,
      );
    }
  }
  for (const question of doc.questions) {
    out.push(
      ...askedOf(question.ask, doc)
        .faults /* what a base map names is not known here: a name that is no place of the map may be a street of it */
        .filter(fault => !(doc.base && /^There is no (?:place|part) called/u.test(fault)))
        .map(fault => `The question "${question.name}" cannot be asked: ${fault}`),
    );
  }
  return out;
}
