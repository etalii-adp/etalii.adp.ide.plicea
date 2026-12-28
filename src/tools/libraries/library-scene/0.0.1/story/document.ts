/* The story of a scene: what a person is shown of a USD scene and in which order (its shots, which together are its
   storyline), what happens when something of the scene is clicked (its interactions) and what is drawn on the scene
   beside what the scene holds (its effects). It is kept in a file of its own beside the scene, which it names and never
   changes, so that one scene can have several stories. No format for this is agreed between the tools that draw USD
   and glTF, which is why it is plain YAML. Nothing here draws or reads a disk. */
import { newShortGuid } from '../../../../../core/platform/ids';
import { nonEmpty } from '../../../../../core/platform/present';

export const VERSION = 1;
export interface Shot {
  id: string;
  name: string;
  /* the camera of the scene it is seen through, by the path of its prim; the viewport's own point where none is given */
  camera?: string;
  /* the time codes of the scene it runs from and to; a scene that stands still where none are given */
  from?: number;
  to?: number;
  /* how long it is shown */
  seconds: number;
  /* what is said under it while it shows */
  caption?: string;
}
export const DOES = ['go', 'say'] as const;
export type Does = (typeof DOES)[number];
export interface Interaction {
  id: string;
  name: string;
  /* the prim that is clicked, by its path: a click on anything under it counts */
  on: string;
  /* what the click does: it goes to a shot, or says a text */
  does: Does;
  shot?: string | undefined;
  text?: string | undefined;
}
export const EFFECTS = ['smoke', 'sparks', 'glow', 'pulse'] as const;
export type EffectKind = (typeof EFFECTS)[number];
export interface Effect {
  id: string;
  name: string;
  kind: EffectKind;
  /* the prim it is drawn at, by its path */
  on: string;
  /* its colour as #rrggbb, and how large it is, 1 for as it comes */
  color?: string;
  size?: number;
  /* the shots it is drawn in, by their ids; in all of them where none is named */
  shots?: string[];
}
export interface StoryDocument {
  story: number;
  /* the scene it is about: the path of its file, from the folder the story is in */
  scene: string;
  shots: Shot[];
  interactions: Interaction[];
  effects: Effect[];
}
export const emptyStory = (): StoryDocument => ({
  story: VERSION,
  scene: '',
  shots: [],
  interactions: [],
  effects: [],
});

/** What effects are called. */
export const EFFECT_LABELS: Readonly<Record<EffectKind, string>> = {
  smoke: 'Smoke',
  sparks: 'Sparks',
  glow: 'Glow',
  pulse: 'Pulse',
};
/** What an effect is called; a kind no story knows, as a file somebody wrote may hold, by its own word. */
export const effectLabel = (kind: string): string =>
  (EFFECT_LABELS as Readonly<Partial<Record<string, string>>>)[kind] ?? kind;
/** What a click does, in words. */
export const DOES_LABELS: Readonly<Record<Does, string>> = { go: 'Goes to a shot', say: 'Says a text' };

const isPlain = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const listOf = <T>(value: unknown): T[] => (Array.isArray(value) ? (value.filter(isPlain) as T[]) : []);

/** A story of whatever a file holds: the lists it lacks are empty, and what is no entry of a list is left out. */
export function storyOf(value: unknown): StoryDocument {
  const held = isPlain(value) ? value : {};
  return {
    ...held,
    story: typeof held.story === 'number' ? held.story : VERSION,
    scene: typeof held.scene === 'string' ? held.scene : '',
    shots: listOf<Shot>(held.shots),
    interactions: listOf<Interaction>(held.interactions),
    effects: listOf<Effect>(held.effects),
  };
}
/** Whether something is a story: a map that names a scene or holds one of its lists. */
export const isStory = (value: unknown): boolean =>
  isPlain(value) &&
  (typeof value.scene === 'string' ||
    Array.isArray(value.shots) ||
    Array.isArray(value.interactions) ||
    Array.isArray(value.effects));

/* ---- keys: what a row of the outline and a function name an entry by ---- */

export type Part = 'shots' | 'interactions' | 'effects';
export const PARTS: readonly Part[] = ['shots', 'interactions', 'effects'];
export const keyOf = (part: Part, id: string): string => `${part}/${id}`;
/** The part and the id a key names; nothing for a key of something else, as a prim of the scene. */
export function keyed(key: string): { part: Part; id: string } | undefined {
  const at = key.indexOf('/');
  const part = key.slice(0, at) as Part;
  return at > 0 && PARTS.includes(part) && !key.startsWith('/') ? { part, id: key.slice(at + 1) } : undefined;
}
export type Entry = Shot | Interaction | Effect;
export const listIn = (doc: StoryDocument, part: Part): Entry[] => doc[part];
/** The entry a key names. */
export const entryOf = (doc: StoryDocument, key: string): Entry | undefined => {
  const named = keyed(key);
  return named ? listIn(doc, named.part).find(one => one.id === named.id) : undefined;
};
const taken = (doc: StoryDocument): Set<string> => new Set(PARTS.flatMap(part => listIn(doc, part).map(one => one.id)));
function freeId(doc: StoryDocument): string {
  const ids = taken(doc);
  let id = newShortGuid();
  while (ids.has(id)) {
    id = newShortGuid();
  }
  return id;
}
function freeName(doc: StoryDocument, part: Part, word: string): string {
  const names = new Set(listIn(doc, part).map(one => one.name));
  let count = listIn(doc, part).length + 1;
  while (names.has(`${word} ${count}`)) {
    count += 1;
  }
  return `${word} ${count}`;
}

/* ---- the storyline: the shots one after the other ---- */

export const SHORTEST = 0.1;
export const LONGEST = 3600;
/** How long a shot is shown: what it says, within what a shot can be. */
export const secondsOf = (shot: Shot): number =>
  typeof shot.seconds === 'number' && Number.isFinite(shot.seconds)
    ? Math.max(SHORTEST, Math.min(LONGEST, shot.seconds))
    : 4;
/** How long the storyline is. */
export const lengthOf = (doc: StoryDocument): number => doc.shots.reduce((sum, shot) => sum + secondsOf(shot), 0);
/** When a shot starts, in seconds into the storyline; nothing for one that is not there. */
export function startOf(doc: StoryDocument, id: string): number | undefined {
  let at = 0;
  for (const shot of doc.shots) {
    if (shot.id === id) {
      return at;
    }
    at += secondsOf(shot);
  }
  return undefined;
}
export interface Showing {
  readonly shot: Shot;
  readonly index: number;
  /* how far into the shot the moment is, from 0 to 1 */
  readonly share: number;
  /* the time code of the scene at the moment, where the shot names time codes */
  readonly code?: number;
}
/** The shot that shows at a moment of the storyline, and how far into it that is. */
export function showingAt(doc: StoryDocument, seconds: number): Showing | undefined {
  let at = 0;
  for (const [index, shot] of doc.shots.entries()) {
    const takes = secondsOf(shot);
    if (seconds < at + takes || index === doc.shots.length - 1) {
      const share = Math.max(0, Math.min(1, (seconds - at) / takes));
      const from = typeof shot.from === 'number' ? shot.from : undefined;
      const to = typeof shot.to === 'number' ? shot.to : from;
      return {
        shot,
        index,
        share,
        ...(from === undefined ? {} : { code: from + ((to ?? from) - from) * share }),
      };
    }
    at += takes;
  }
  return undefined;
}
/** Whether an effect is drawn in a shot. */
export const drawnIn = (effect: Effect, shot: Shot | undefined): boolean =>
  !effect.shots?.length || (!!shot && effect.shots.includes(shot.id));
/** The interaction of a prim that is clicked: the first on the prim itself or on a prim it is under. */
export const interactionOn = (doc: StoryDocument, path: string): Interaction | undefined =>
  doc.interactions.find(one => !!one.on && (path === one.on || path.startsWith(`${one.on}/`)));

/* ---- changes: each on a copy the caller made, answering the key of what it made ---- */

/** Adds a shot, with what is said of it, after another or at the end; answers its key. */
export function addShot(doc: StoryDocument, says: Partial<Omit<Shot, 'id'>> = {}, after?: string): string {
  const shot: Shot = {
    id: freeId(doc),
    name: nonEmpty(says.name?.trim()) ?? freeName(doc, 'shots', 'Shot'),
    seconds: 4,
  };
  Object.assign(shot, { ...says, name: shot.name, seconds: says.seconds ?? 4 });
  const at = after ? doc.shots.findIndex(one => one.id === after) : -1;
  doc.shots.splice(at < 0 ? doc.shots.length : at + 1, 0, shot);
  return keyOf('shots', shot.id);
}
/** Adds an interaction, with what is said of it; answers its key. */
export function addInteraction(doc: StoryDocument, says: Partial<Omit<Interaction, 'id'>> = {}): string {
  const made: Interaction = {
    id: freeId(doc),
    name: nonEmpty(says.name?.trim()) ?? freeName(doc, 'interactions', 'Interaction'),
    on: says.on ?? '',
    does: says.does ?? 'go',
  };
  Object.assign(made, { ...says, name: made.name, on: made.on, does: made.does });
  doc.interactions.push(made);
  return keyOf('interactions', made.id);
}
/** Adds an effect, with what is said of it; answers its key. */
export function addEffect(doc: StoryDocument, says: Partial<Omit<Effect, 'id'>> = {}): string {
  const kind = says.kind ?? 'smoke';
  const made: Effect = {
    id: freeId(doc),
    name: nonEmpty(says.name?.trim()) ?? freeName(doc, 'effects', EFFECT_LABELS[kind]),
    kind,
    on: says.on ?? '',
  };
  Object.assign(made, { ...says, name: made.name, kind, on: made.on });
  doc.effects.push(made);
  return keyOf('effects', made.id);
}
/** Takes entries away by their keys, and with a shot what names it: an interaction goes nowhere, an effect shows in
    one shot less. */
export function removeEntries(doc: StoryDocument, keys: readonly string[]): void {
  for (const key of keys) {
    const named = keyed(key);
    if (!named) {
      continue;
    }
    const list = listIn(doc, named.part);
    const at = list.findIndex(one => one.id === named.id);
    if (at < 0) {
      continue;
    }
    list.splice(at, 1);
    if (named.part === 'shots') {
      for (const one of doc.interactions) {
        if (one.shot === named.id) {
          delete one.shot;
        }
      }
      for (const one of doc.effects) {
        if (one.shots?.includes(named.id)) {
          const left = one.shots.filter(id => id !== named.id);
          if (left.length) {
            one.shots = left;
          } else {
            delete one.shots;
          }
        }
      }
    }
  }
}
/** Moves a shot one place earlier or later in the storyline; false where it is at the end already. */
export function moveShot(doc: StoryDocument, id: string, by: -1 | 1): boolean {
  const at = doc.shots.findIndex(one => one.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= doc.shots.length) {
    return false;
  }
  const [shot] = doc.shots.splice(at, 1);
  if (shot) {
    doc.shots.splice(to, 0, shot);
  }
  return true;
}
