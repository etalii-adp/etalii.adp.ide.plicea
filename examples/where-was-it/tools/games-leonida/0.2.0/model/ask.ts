/* The questions a map is asked. A question is words, and clues such as kind:wildlife, near:"Old pier"<2, height>300 and
   sees:Lighthouse. It finds places; and the clues that are about the ground also find where on the map all of them are
   true, though nobody put a place there yet. That is how a place is found of which somebody only remembers what they saw. */
import { nth } from '../../../../../core/platform/present';
import type { Place, Region, ToolDocument } from '../document';
import { cellOf, COLS, type Ground, groundFor, heightAt, ROWS, spotOf } from './ground';
import { isKind, isSure, kindOf, KINDS } from './kinds';
import { apart, type Spot } from './shapes';
import { EYES, heartOf, landOf, sightFrom } from './sight';
import type { Named } from './base';

export type Known = Pick<ToolDocument, 'land' | 'regions' | 'heights' | 'places' | 'wide'> & {
  /** What a base map names: its towns, peaks and streets, which a question can be about as about a place. */
  readonly named?: readonly Named[];
};
export interface Clue {
  readonly what: 'word' | 'kind' | 'in' | 'near' | 'height' | 'sees' | 'when' | 'sure' | 'stars' | 'by';
  readonly value: string;
  readonly than?: '<' | '>';
  readonly number?: number;
  readonly not: boolean;
  /** The clue as it was typed. */
  readonly said: string;
}
export interface Asked {
  readonly clues: readonly Clue[];
  readonly faults: readonly string[];
}
export const CLUES: ReadonlyArray<{ readonly word: string; readonly about: string }> = [
  { word: 'kind:', about: 'What it is, as kind:wildlife' },
  { word: 'in:', about: 'The part of the state it is in' },
  { word: 'near:', about: 'Close to a place, as near:Pier<2 for within 2 km' },
  { word: 'height>', about: 'How high it is, in meters' },
  { word: 'sees:', about: 'What can be seen from there' },
  { word: 'when:', about: 'day or night' },
  { word: 'sure:', about: 'seen, heard or sketch' },
  { word: 'stars>', about: 'How good it is' },
  { word: 'by:', about: 'Who put it on the map' },
];
/** How near is near, in kilometers, where a question does not say. */
const NEAR = 1;
/* a clue, with a name between quotes where it has spaces, or a word */
const PART =
  /(-?)(?:(kind|in|near|sees|when|sure|by):(?:"([^"]*)"?|([^\s<>"]*))(?:([<>])([^\s]*))?|(height|stars)\s*([<>])\s*([^\s]*)|"([^"]*)"?|(\S+))/giu;
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const same = (name: string, asked: string): boolean => plain(name).includes(plain(asked));
/** The place a clue names: the one of that name, else the first that has it in its name. */
export const placeNamed = <P extends { readonly name: string }>(places: readonly P[], asked: string): P | undefined =>
  asked.trim()
    ? (places.find(one => plain(one.name) === plain(asked)) ?? places.find(one => same(one.name, asked)))
    : undefined;

/* what a clue such as near: or sees: names: a place of the map, or else something the base map names */
interface Marked {
  readonly at: Spot;
  readonly tall?: number;
  readonly along?: readonly number[];
}
const markNamed = (known: Known, asked: string): Marked | undefined =>
  placeNamed(known.places, asked) ?? placeNamed(known.named ?? [], asked);
/* how far a spot is from what is marked: from the nearest point of a street, or from the place itself */
function farFrom(mark: Marked, spot: Spot): number {
  if (!mark.along?.length) {
    return apart(spot, mark.at);
  }
  let near = Infinity;
  for (let at = 0; at < mark.along.length; at += 2) {
    near = Math.min(near, Math.hypot(nth(mark.along, at) - spot[0], nth(mark.along, at + 1) - spot[1]));
  }
  return near;
}
function faultOf(clue: Clue, known: Known): string | undefined {
  const { what, value } = clue;
  if ((what === 'height' || what === 'stars' || clue.than) && !Number.isFinite(clue.number)) {
    return `"${clue.said}" needs a number.`;
  }
  if (what === 'kind' && !isKind(value)) {
    return `"${value}" is no kind: it is one of ${KINDS.map(one => one.kind).join(', ')}.`;
  }
  if (what === 'when' && value !== 'day' && value !== 'night') {
    return `"${clue.said}" is day or night.`;
  }
  if (what === 'sure' && !isSure(value)) {
    return `"${clue.said}" is seen, heard or sketch.`;
  }
  if ((what === 'near' || what === 'sees') && !markNamed(known, value)) {
    return `There is no place called "${value}".`;
  }
  return what === 'in' && !placeNamed(known.regions, value) ? `There is no part called "${value}".` : undefined;
}
/** The clues of a question, and what is wrong with them. */
export function askedOf(ask: string, known: Known): Asked {
  const clues: Clue[] = [];
  for (const [said, minus, named, quoted, bare, than, number, measure, side, size, words, word] of ask.matchAll(PART)) {
    const sided = (than ?? side) as '<' | '>' | undefined;
    const counted = number ?? size;
    clues.push({
      what: (named ?? measure ?? 'word').toLowerCase() as Clue['what'],
      value: quoted ?? bare ?? words ?? word ?? '',
      not: minus === '-',
      said,
      ...(sided ? { than: sided } : {}),
      ...(counted === undefined ? {} : { number: counted === '' ? Number.NaN : Number(counted) }),
    });
  }
  const faults = clues.map(clue => faultOf(clue, known)).filter(one => one !== undefined);
  return { clues, faults };
}
/** The part of the state a place is in: the one whose middle is nearest for its reach. */
export function regionAt(regions: readonly Region[], spot: Spot): Region | undefined {
  const far = (one: Region): number => apart(one.at, spot) / Math.max(1, one.reach);
  return regions.reduce<Region | undefined>((best, one) => (!best || far(one) < far(best) ? one : best), undefined);
}

/* whether a clue about the ground is true, at every point of it; nothing for a clue that is about a place alone */
function groundMask(clue: Clue, known: Known, ground: Ground): Uint8Array | undefined {
  const every = (test: (cell: number) => boolean): Uint8Array => {
    const out = new Uint8Array(COLS * ROWS);
    for (let cell = 0; cell < out.length; cell++) {
      out[cell] = test(cell) ? 1 : 0;
    }
    return out;
  };
  const more = (value: number): boolean =>
    clue.than === '<' ? value < (clue.number ?? 0) : value > (clue.number ?? 0);
  if (clue.what === 'height') {
    return every(cell => more(nth(ground.meters, cell)));
  }
  if (clue.what === 'in') {
    const region = placeNamed(known.regions, clue.value);
    return region && every(cell => nth(ground.shore, cell) > 0 && regionAt(known.regions, spotOf(cell)) === region);
  }
  const place = clue.what === 'near' || clue.what === 'sees' ? markNamed(known, clue.value) : undefined;
  if (!place) {
    return undefined;
  }
  if (clue.what === 'sees') {
    return sightFrom(ground, place.at, (place.tall ?? 0) + EYES);
  }
  const far = ((clue.number ?? NEAR) * 1000) / ground.unit;
  return every(cell => farFrom(place, spotOf(cell)) < far === (clue.than !== '>'));
}
function placeIs(clue: Clue, place: Place, known: Known, ground: Ground): boolean {
  switch (clue.what) {
    case 'word':
      return [place.name, place.note ?? '', place.kind, kindOf(place.kind).name, ...(place.tags ?? [])].some(text =>
        same(text, clue.value),
      );
    case 'kind':
      return place.kind === clue.value;
    case 'when':
      return place.when === undefined || place.when === clue.value;
    case 'sure':
      return place.sure === clue.value;
    case 'by':
      return same(place.by ?? '', clue.value);
    case 'stars':
      return clue.than === '<' ? (place.stars ?? 0) < (clue.number ?? 0) : (place.stars ?? 0) > (clue.number ?? 0);
    case 'height': {
      const high = heightAt(ground, place.at);
      return clue.than === '<' ? high < (clue.number ?? 0) : high > (clue.number ?? 0);
    }
    case 'in':
      return regionAt(known.regions, place.at) === placeNamed(known.regions, clue.value);
    case 'near':
    case 'sees':
      return placeNamed(known.places, clue.value) !== place && !!groundMask(clue, known, ground)?.[cellOf(place.at)];
  }
}
export interface Answer extends Asked {
  readonly places: readonly Place[];
  /** What the base map names that the words of the question are in: a street, a town, a peak. */
  readonly named?: readonly Named[];
  /** Where on the ground every clue about it is true; nothing where no clue is about the ground. */
  readonly where?: Uint8Array;
  /** How many square kilometers of land that is, and the middle of the largest part of it. */
  readonly land: number;
  readonly heart?: Spot;
}
/** What a question finds: the places, and where on the map its clues are true. An empty question finds every place. */
export function answerTo(ask: string, known: Known): Answer {
  const ground = groundFor(known);
  const asked = askedOf(ask, known);
  if (asked.faults.length) {
    return { ...asked, places: [], land: 0 };
  }
  const { clues } = asked;
  const places = known.places.filter(place => clues.every(clue => placeIs(clue, place, known, ground) !== clue.not));
  /* the words of a question also find what the base map names; a clue that is about a place of one's own finds none */
  const words = clues.filter(clue => clue.what === 'word');
  const named =
    words.length && words.length === clues.length
      ? (known.named ?? []).filter(one => words.every(word => same(`${one.name} ${one.kind}`, word.value) !== word.not))
      : [];
  const masks = clues.flatMap(clue => {
    const mask = groundMask(clue, known, ground);
    return mask ? [clue.not ? mask.map(one => 1 - one) : mask] : [];
  });
  if (!masks.length) {
    return { ...asked, places, named, land: 0 };
  }
  const where = new Uint8Array(COLS * ROWS);
  for (let cell = 0; cell < where.length; cell++) {
    where[cell] = nth(ground.shore, cell) > 0 && masks.every(mask => mask[cell]) ? 1 : 0;
  }
  const heart = heartOf(where);
  return { ...asked, places, where, land: landOf(ground, where), ...(heart ? { heart } : {}) };
}

export interface Hint {
  /** The question as it becomes, and what is said of it. */
  readonly ask: string;
  readonly word: string;
  readonly about: string;
}
const quoted = (name: string): string => (/[\s"<>]/.test(name) ? `"${name}"` : name);
/** How the last clue of a question can be ended, while it is typed. */
export function hintsFor(ask: string, known: Known): Hint[] {
  const last = /(?:^|\s)(-?)((?:kind|in|near|sees|when|sure|by):"?[^"<>]*|[^\s":<>]*)$/iu.exec(ask);
  if (!last) {
    return [];
  }
  const [, minus = '', typed = ''] = last;
  const before = ask.slice(0, ask.length - typed.length - minus.length) + minus;
  const [, clue = '', value = ''] = /^(\w+):"?(.*)$/u.exec(typed) ?? [];
  const from = (words: ReadonlyArray<readonly [word: string, about: string]>): Hint[] =>
    words
      .filter(([word]) => same(word, value) && plain(word) !== plain(value))
      .map(([word, about]) => ({ ask: `${before}${clue}:${quoted(word)}`, word, about }));
  switch (clue.toLowerCase()) {
    case '':
      return CLUES.filter(one => one.word.startsWith(typed.toLowerCase())).map(one => ({
        ask: before + one.word,
        ...one,
      }));
    case 'kind':
      return from(KINDS.map(one => [one.kind, one.name] as const));
    case 'when':
      return from([
        ['day', 'By daylight'],
        ['night', 'In the dark'],
      ]);
    case 'sure':
      return from([
        ['seen', 'Somebody was there'],
        ['heard', 'Somebody heard of it'],
        ['sketch', 'Only a sketch'],
      ]);
    case 'in':
      return from(known.regions.map(one => [one.name, 'Part of the state'] as const));
    case 'by':
      return from(
        [...new Set(known.places.flatMap(one => one.by ?? []))].map(name => [name, 'Put it on the map'] as const),
      );
    default:
      return from([
        ...known.places.map(one => [one.name, kindOf(one.kind).name] as const),
        ...(known.named ?? []).map(one => [one.name, `On the base map: a ${one.kind}`] as const),
      ]).slice(0, 8);
  }
}
