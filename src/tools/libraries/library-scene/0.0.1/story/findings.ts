/* What is wrong with the story of a scene, for Problems and the agent. */
import { DOES, EFFECTS, type Entry, LONGEST, PARTS, SHORTEST, type StoryDocument, keyOf, listIn } from './document';

/* ---- what is wrong with a story ---- */

/** Whether a path leads out of the folder it is read from: one from a root or a drive, an address, or one that goes up. */
export const leavesFolder = (path: string): boolean =>
  /^(?:[a-z]+:|\/|\\)/i.test(path) || path.split('/').includes('..');

export interface StoryFinding {
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly key?: string;
}
/* what is known of the scene a story is about: the paths of its prims and of its cameras, and the time codes it runs
   from and to where anything moves */
export interface SceneKnown {
  readonly prims: ReadonlySet<string>;
  readonly cameras: ReadonlySet<string>;
  readonly start?: number;
  readonly end?: number;
}
const COLOUR = /^#[0-9a-fA-F]{6}$/;
const called = (one: Entry): string => `"${one.name || one.id}"`;

/** What is wrong with a story by itself, and with what it names of its scene where the scene is known. */
export function findingsOf(doc: StoryDocument, scene?: SceneKnown): StoryFinding[] {
  const found: StoryFinding[] = [];
  const say = (severity: StoryFinding['severity'], message: string, key?: string): void => {
    found.push({ severity, message, ...(key ? { key } : {}) });
  };
  if (!doc.scene.trim()) {
    say('error', 'The story names no scene: say which USD scene it is about');
  } else if (leavesFolder(doc.scene)) {
    say('error', `The scene "${doc.scene}" is not a file in the folder of the story or under it`);
  }
  const seen = new Set<string>();
  for (const part of PARTS) {
    for (const one of listIn(doc, part)) {
      const key = keyOf(part, one.id);
      if (typeof one.id !== 'string' || !one.id) {
        say('error', `An entry of ${part} has no id`);
        continue;
      }
      if (seen.has(one.id)) {
        say('error', `The id "${one.id}" is used twice`, key);
      }
      seen.add(one.id);
      if (typeof one.name !== 'string' || !one.name.trim()) {
        say('warning', `An entry of ${part} has no name`, key);
      }
    }
  }
  const shots = new Set(doc.shots.map(one => one.id));
  const prim = (one: Entry, path: unknown, what: string, key: string, needed: boolean): void => {
    if (typeof path !== 'string' || !path) {
      if (needed) {
        say('error', `${what} ${called(one)} names no prim`, key);
      }
    } else if (!path.startsWith('/')) {
      say('error', `${what} ${called(one)} names "${path}", which is no path of a prim: a path starts with /`, key);
    } else if (scene && !scene.prims.has(path)) {
      say('error', `${what} ${called(one)} names the prim ${path}, which the scene does not have`, key);
    }
  };
  for (const shot of doc.shots) {
    const key = keyOf('shots', shot.id);
    if (typeof shot.seconds !== 'number' || !(shot.seconds >= SHORTEST) || shot.seconds > LONGEST) {
      say(
        'error',
        `The shot ${called(shot)} is shown for ${String(shot.seconds)} seconds: it is ${SHORTEST} to ${LONGEST}`,
        key,
      );
    }
    prim(shot, shot.camera, 'The shot', key, false);
    if (scene && shot.camera && scene.prims.has(shot.camera) && !scene.cameras.has(shot.camera)) {
      say('error', `The shot ${called(shot)} looks through ${shot.camera}, which is no camera`, key);
    }
    for (const name of ['from', 'to'] as const) {
      const code = shot[name];
      if (code !== undefined && (typeof code !== 'number' || !Number.isFinite(code))) {
        say(
          'error',
          `The shot ${called(shot)} has "${String(code)}" as the time code it runs ${name}: that is a number`,
          key,
        );
      } else if (
        code !== undefined &&
        scene?.start !== undefined &&
        scene.end !== undefined &&
        (code < scene.start || code > scene.end)
      ) {
        say(
          'warning',
          `The shot ${called(shot)} runs ${name} time code ${code}, and the scene moves from ${scene.start} to ${scene.end}`,
          key,
        );
      }
    }
    if (shot.to !== undefined && shot.from === undefined) {
      say('warning', `The shot ${called(shot)} says the time code it runs to and not the one it runs from`, key);
    }
  }
  for (const one of doc.interactions) {
    const key = keyOf('interactions', one.id);
    prim(one, one.on, 'The interaction', key, true);
    if (!DOES.includes(one.does)) {
      say('error', `The interaction ${called(one)} does "${String(one.does)}": it is one of ${DOES.join(', ')}`, key);
    } else if (one.does === 'go' && !one.shot) {
      say('error', `The interaction ${called(one)} goes to a shot and names none`, key);
    } else if (one.does === 'go' && one.shot && !shots.has(one.shot)) {
      say('error', `The interaction ${called(one)} goes to a shot the story does not have`, key);
    } else if (one.does === 'say' && !one.text?.trim()) {
      say('error', `The interaction ${called(one)} says a text and has none`, key);
    }
  }
  for (const one of doc.effects) {
    const key = keyOf('effects', one.id);
    prim(one, one.on, 'The effect', key, true);
    if (!EFFECTS.includes(one.kind)) {
      say('error', `The effect ${called(one)} is "${String(one.kind)}": it is one of ${EFFECTS.join(', ')}`, key);
    }
    if (one.color !== undefined && (typeof one.color !== 'string' || !COLOUR.test(one.color))) {
      say(
        'error',
        `The effect ${called(one)} has the colour "${String(one.color)}": a colour is written as #rrggbb`,
        key,
      );
    }
    if (one.size !== undefined && (typeof one.size !== 'number' || !(one.size > 0) || one.size > 100)) {
      say('error', `The effect ${called(one)} has the size ${String(one.size)}: it is above 0 and 100 at most`, key);
    }
    for (const id of one.shots ?? []) {
      if (!shots.has(id)) {
        say('error', `The effect ${called(one)} is drawn in a shot the story does not have`, key);
      }
    }
  }
  return found;
}
