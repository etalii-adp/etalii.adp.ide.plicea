/* A map on its base map: the shores, the lakes and the peaks of the base map come under what a person put in themselves,
   so that the ground, the sights and the routes are worked out for both together. The map itself keeps only its own. */
import type { Height, Land, Region, ToolDocument } from '../document';
import { type Base, baseOf, type Frame, type Named } from './base';
import { TALL, WIDTH } from '../document';

/** Where the sketch of a map lies in the game; nothing for a map that does not say so. */
export const frameOf = (doc: Pick<ToolDocument, 'origin' | 'wide'>): Frame | undefined =>
  doc.origin ? { west: doc.origin[0], north: doc.origin[1], unit: (doc.wide * 1000) / WIDTH } : undefined;

/** Reads the base map of a map from the texts of its parts; nothing where the map has none or no part is a map. */
export function baseFrom(doc: ToolDocument, texts: readonly string[]): Base | undefined {
  const frame = frameOf(doc);
  if (!frame || !texts.length) {
    return undefined;
  }
  const features: unknown[] = [];
  let attribution: unknown;
  for (const text of texts) {
    try {
      const read = JSON.parse(text) as { features?: unknown; attribution?: unknown };
      if (Array.isArray(read.features)) {
        features.push(...(read.features as unknown[]));
        attribution ??= read.attribution;
      }
    } catch {
      /* a part that is no JSON brings nothing */
    }
  }
  const base = baseOf({ features, attribution }, frame);
  return base.roads.length + base.land.length ? base : undefined;
}
/** A map with what its base map knows: what is named there is asked about too, and is no part of the map itself. */
export type Full = ToolDocument & { readonly named?: readonly Named[] };
/* how far a town of the base map reaches where a question asks what is in it, in meters */
const TOWN = 1500;
/** The map with the land, the heights and the towns of its base map under its own. */
export function based(doc: ToolDocument, base: Base | undefined): Full {
  if (!base) {
    return doc;
  }
  const unit = frameOf(doc)?.unit ?? 1;
  const land: Land[] = [
    ...base.land.map((shore, at) => ({ id: `base-land-${at}`, name: 'Land', shore, exact: true })),
    ...base.lakes.map((shore, at) => ({ id: `base-lake-${at}`, name: 'Lake', shore, lake: true, exact: true })),
  ];
  const heights: Height[] = base.named.flatMap((one, at) =>
    one.meters === undefined
      ? []
      : [{ id: `base-height-${at}`, at: one.at, meters: one.meters, sure: 'seen' as const }],
  );
  const own = new Set(doc.regions.map(one => one.name.toLowerCase()));
  const regions: Region[] = base.named.flatMap((one, at) =>
    one.kind === 'town' && !own.has(one.name.toLowerCase())
      ? [{ id: `base-town-${at}`, name: one.name, at: one.at, reach: TOWN / unit }]
      : [],
  );
  return {
    ...doc,
    land: [...land, ...doc.land],
    heights: [...heights, ...doc.heights],
    regions: [...doc.regions, ...regions],
    named: base.named,
  };
}
/** The address of the folder of the base map of a map, beside its own file. */
export const baseAddress = (address: string, base: string): string =>
  [...address.split('/').slice(0, -1), base].join('/');

/** A base map that can be laid under a map: its folder, and where the sketch lies on it so that all of it fits. */
export interface Found {
  folder: string;
  origin: [number, number];
  wide: number;
}
/* the least and the most of every place in a part, read from its text without making the features */
function reach(text: string, box: number[]): void {
  for (const [, x, y] of text.matchAll(/\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]/gu)) {
    box[0] = Math.min(box[0] ?? Infinity, Number(x));
    box[1] = Math.min(box[1] ?? Infinity, Number(y));
    box[2] = Math.max(box[2] ?? -Infinity, Number(x));
    box[3] = Math.max(box[3] ?? -Infinity, Number(y));
  }
}
/* where the sketch lies so that the whole base map is on it, with a little sea around */
function fit([west = 0, south = 0, east = 0, north = 0]: number[]): Pick<Found, 'origin' | 'wide'> {
  const unit = Math.ceil(Math.max((east - west) / WIDTH, (north - south) / TALL) * 1.03 * 10) / 10;
  return {
    wide: unit,
    origin: [
      Math.floor(((west + east) / 2 - (WIDTH / 2) * unit) / 100) * 100,
      Math.ceil(((south + north) / 2 + (TALL / 2) * unit) / 100) * 100,
    ],
  };
}
/** Where a map lies on a base map so that the whole of it shows, from the texts of its parts; nothing where they hold
    no place. */
export function layFor(folder: string, texts: readonly string[]): Found | undefined {
  const box: number[] = [];
  for (const text of texts) {
    reach(text, box);
  }
  return box.length === 4 ? { folder, ...fit(box) } : undefined;
}
