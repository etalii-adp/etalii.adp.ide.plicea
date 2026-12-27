/* What the functions NATO Vector Graphics data offers the agent share (agent.ts, changes.ts): an element found by its key,
   and a place as an argument. */
import type { NvgText } from '../../document';
import { allOf, type NvgDocument } from '../../format/read-nvg';
import type { NvgElement } from '../../format/read';
import { elementOf } from '../../format/write';

export type Doc = NvgText;
export type Args = Readonly<Record<string, unknown>>;

/* an element by its key, refused where none has it */
export function elementAt(document: NvgDocument, key: string): NvgElement {
  const element = elementOf(document, key);
  if (!element) {
    throw new Error(
      `No element has the key "${key}". The keys are: ${
        allOf(document.elements)
          .slice(0, 40)
          .map(one => one.key)
          .join(', ') || 'none'
      }.`,
    );
  }
  return element;
}

/* a longitude and latitude, each within its bounds */
export function placeArg(value: unknown, name: string): [number, number] {
  const place = value as { longitude?: unknown; latitude?: unknown } | null;
  const longitude = place?.longitude;
  const latitude = place?.latitude;
  if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) {
    throw new Error(`${name}.longitude is a number from -180 to 180.`);
  }
  if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) {
    throw new Error(`${name}.latitude is a number from -90 to 90.`);
  }
  return [longitude, latitude];
}
export const PLACE = {
  type: 'object',
  description: 'A place: its longitude and latitude in degrees.',
  properties: {
    longitude: { type: 'number', minimum: -180, maximum: 180, description: 'Degrees east, -180 to 180.' },
    latitude: { type: 'number', minimum: -90, maximum: 90, description: 'Degrees north, -90 to 90.' },
  },
  required: ['longitude', 'latitude'],
} as const;
export const KEY = {
  type: 'string',
  description: 'The key of the element, as the list of elements gives it.',
} as const;
