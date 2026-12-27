/* What the service of the Scene Story is made of: what it offers the agent a person set, the story in words and the
   functions that change it as a person does on the page; what is wrong with its file, with the scene it names read
   beside it, so that a shot through a camera the scene does not have is a Problem; and how it is shared by a
   collaboration (spec 102): each shot, interaction and effect an object of its own, known by its id, and the scene it
   names one object more, so that two people who each add a shot both keep theirs. Nothing here reads a disk or
   draws. */
import type { Doc } from './describe-story';
import { type Effect, type Interaction, type Shot, VERSION, emptyStory, isStory, storyOf } from '../story/document';
import type { Lines, Shared, Sharing, SharingKit } from '../../../../ide/ide-collaboration/0.0.1/public';
import { isShortGuid, newShortGuid } from '../../../../../core/platform/ids';
import type { TextForm } from '../../../../../core/platform/disk';

/* ---- sharing ---- */

type Settings = Pick<Doc, 'story' | 'scene'>;
export type StoryObject =
  | ({ id: string; t: 's'; order: number } & Omit<Shot, 'id'>)
  | ({ id: string; t: 'i'; order: number } & Omit<Interaction, 'id'>)
  | ({ id: string; t: 'e'; order: number } & Omit<Effect, 'id'>)
  | ({ id: string; t: 'd'; order: number } & Settings);
type StoryShared = Shared<StoryObject>;
const STORY = 'd.story';
const MOST_TEXT = 100_000;
const KEYS = {
  s: ['id', 't', 'order', 'name', 'camera', 'from', 'to', 'seconds', 'caption'],
  i: ['id', 't', 'order', 'name', 'on', 'does', 'shot', 'text'],
  e: ['id', 't', 'order', 'name', 'kind', 'on', 'color', 'size', 'shots'],
  d: ['id', 't', 'order', 'story', 'scene'],
} as const;
const TEXTS = {
  s: ['name', 'camera', 'caption'],
  i: ['name', 'on', 'does', 'shot', 'text'],
  e: ['name', 'kind', 'on', 'color'],
  d: ['scene'],
} as const;
const NUMBERS = { s: ['from', 'to', 'seconds'], i: [], e: ['size'], d: ['story'] } as const;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function lineOf(object: StoryObject): string {
  const line: Record<string, unknown> = {};
  for (const key of KEYS[object.t]) {
    const value = (object as Record<string, unknown>)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
function objectOf(text: string): StoryObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 's' && t !== 'i' && t !== 'e' && t !== 'd') {
    return undefined;
  }
  if (Object.keys(object).some(key => !(KEYS[t] as readonly string[]).includes(key))) {
    return undefined;
  }
  if (typeof object.id !== 'string' || !isNumber(object.order)) {
    return undefined;
  }
  if (t === 'd' ? object.id !== STORY : !object.id.startsWith(`${t}.`) || !isShortGuid(object.id.slice(2))) {
    return undefined;
  }
  if ((TEXTS[t] as readonly string[]).some(key => object[key] !== undefined && !isText(object[key]))) {
    return undefined;
  }
  if ((NUMBERS[t] as readonly string[]).some(key => object[key] !== undefined && !isNumber(object[key]))) {
    return undefined;
  }
  if (t !== 'd' && !isText(object.name)) {
    return undefined;
  }
  if (
    t === 'e' &&
    object.shots !== undefined &&
    !(Array.isArray(object.shots) && object.shots.length <= 1000 && object.shots.every(isShortGuid))
  ) {
    return undefined;
  }
  return object as StoryObject;
}
/** A shared object of a story as a line, and back. */
export const STORY_LINES: Lines<StoryObject> = { lineOf, objectOf };

const membersOf = (one: object, keys: readonly string[]): object =>
  Object.fromEntries(
    keys.flatMap(key => {
      const value = (one as Record<string, unknown>)[key];
      return value === undefined ? [] : [[key, value]];
    }),
  );
const PART_OF = { s: 'shots', i: 'interactions', e: 'effects' } as const;

/** The story made of its shared objects. */
export function storyDocOf(shared: StoryShared): Doc {
  const sorted = (t: StoryObject['t']): StoryObject[] =>
    shared.objects.filter(object => object.t === t).sort((a, b) => a.order - b.order);
  const settings = sorted('d')[0];
  const entries = <T extends { id: string }>(t: 's' | 'i' | 'e'): T[] =>
    sorted(t).map(object => {
      const entry: object = { id: object.id.slice(2), ...membersOf(object, KEYS[t].slice(3)) };
      return entry as T;
    });
  return {
    story: VERSION,
    scene: '',
    ...(settings ? (membersOf(settings, KEYS.d.slice(3)) as Settings) : {}),
    shots: entries<Shot>('s'),
    interactions: entries<Interaction>('i'),
    effects: entries<Effect>('e'),
  };
}
/** Whether an entry has no id a story can be shared by: none that is a ShortGuid, or one another entry has. */
export function storyNeedsIds(doc: Doc): boolean {
  const seen = new Set<string>();
  return [...doc.shots, ...doc.interactions, ...doc.effects].some(one => {
    if (!isShortGuid(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}
/* the story with an id for every entry that has none it can be shared by; what named a shot by its old id names it by
   its new one */
function withIds(given: Doc): Doc {
  const doc = storyOf(structuredClone(given));
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const one of [...doc.shots, ...doc.interactions, ...doc.effects]) {
    if (!isShortGuid(one.id) || taken.has(one.id)) {
      let id = newShortGuid();
      while (taken.has(id)) {
        id = newShortGuid();
      }
      if (one.id && !taken.has(one.id) && !renamed.has(one.id)) {
        renamed.set(one.id, id);
      }
      one.id = id;
    }
    taken.add(one.id);
  }
  for (const one of doc.interactions) {
    if (one.shot) {
      one.shot = renamed.get(one.shot) ?? one.shot;
    }
  }
  for (const one of doc.effects) {
    if (one.shots) {
      one.shots = one.shots.map(id => renamed.get(id) ?? id);
    }
  }
  return doc;
}
/** The shared objects of a story, keeping the numbers of the entries that kept their places. */
export function storySharedOf(ordersOf: SharingKit['ordersOf'], given: Doc, before?: StoryShared): StoryShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const objects: StoryObject[] = [{ id: STORY, t: 'd', order: 0, story: doc.story, scene: doc.scene }];
  for (const t of ['s', 'i', 'e'] as const) {
    const list: ReadonlyArray<Shot | Interaction | Effect> = doc[PART_OF[t]];
    const ids = list.map(one => `${t}.${one.id}`);
    const orders = ordersOf(ids, was);
    list.forEach((one, at) => {
      const object: object = { ...membersOf(one, KEYS[t].slice(3)), id: ids[at], t, order: orders[at] };
      objects.push(object as StoryObject);
    });
  }
  return { objects };
}

/** How a Scene Story is shared, under the names its tool gives, with how the tool reads and writes its file. */
export const storySharing =
  (kind: string, fileKind: string, text: TextForm<Doc>): Sharing =>
  kit =>
    kit.jsonForm<Doc, StoryObject>({
      kind,
      fileKind,
      called: 'Scene Story',
      lines: STORY_LINES,
      isDocument: (value: unknown): value is Doc => isStory(value),
      empty: emptyStory,
      sharedOf: (doc, before) => storySharedOf(kit.ordersOf, storyOf(doc), before),
      docOf: storyDocOf,
      rewrite: doc => storyNeedsIds(storyOf(doc)),
      wrong: 'A scene story names its scene and holds shots, interactions and effects.',
      text,
    });
