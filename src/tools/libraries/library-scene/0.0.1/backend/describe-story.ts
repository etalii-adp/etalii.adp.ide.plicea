/* What the agent reads of the story of a scene, and the arguments its functions take. */
import {
  type Effect,
  type Interaction,
  LONGEST,
  SHORTEST,
  type Shot,
  type StoryDocument,
  effectLabel,
  isStory,
  lengthOf,
  secondsOf,
  startOf,
  storyOf,
} from '../story/document';
import { type SceneKnown, findingsOf } from '../story/findings';
import { eachPrim, readUsd } from '../usd/read-usd';
import { timingOf } from '../usd/xform';
import type { Finding, FindingChecks } from '../../../../../core/platform/service/statement';
import { namedIn, numberArg, textsArg } from '../../../../../core/platform/service/agent-kit';
import { drop } from '../../../../../core/platform/drop';
import { nth } from '../../../../../core/platform/present';

export type Doc = StoryDocument;
type Args = Readonly<Record<string, unknown>>;
/* how the tool reads and writes the text of its file (its disk/ folder states it) */
export interface StoryText {
  readonly read: (source: string) => unknown;
  readonly write: (document: Doc, was?: string) => string;
}

/* ---- the scene a story names, as far as a story needs to know it ---- */

/** What a story needs to know of the text of a USD scene: its prims, its cameras and the time codes it runs over. */
export function sceneKnown(text: string): SceneKnown {
  const layer = readUsd(text);
  const prims = eachPrim(layer).filter(prim => prim.specifier === 'def');
  const timing = timingOf(layer);
  return {
    prims: new Set(prims.map(prim => prim.path)),
    cameras: new Set(prims.filter(prim => prim.type === 'Camera').map(prim => prim.path)),
    ...(timing.end > timing.start ? { start: timing.start, end: timing.end } : {}),
  };
}

/* ---- checks ---- */

export const storyChecks: FindingChecks = async file => {
  if (!isStory(file.document)) {
    return [];
  }
  const doc = storyOf(file.document);
  let scene: SceneKnown | undefined;
  const found: Finding[] = [];
  if (doc.scene.trim() && file.beside) {
    const text = await file.beside(doc.scene);
    if (text === undefined) {
      found.push({ severity: 'error', message: `The scene ${doc.scene} is not there, or is no text` });
    } else if (!text.trimStart().startsWith('#usda')) {
      found.push({ severity: 'error', message: `The scene ${doc.scene} is no USD text layer (.usda)` });
    } else {
      scene = sceneKnown(text);
    }
  }
  return [...found, ...findingsOf(doc, scene).map(({ severity, message }): Finding => ({ severity, message }))];
};

/* ---- the agent ---- */

export const shotNamed = (doc: Doc, named: string): Shot => {
  const at = namedIn(
    doc.shots,
    named,
    'shot',
    one => one.id,
    one => one.name,
  );
  return nth(doc.shots, at);
};
export const interactionNamed = (doc: Doc, named: string): Interaction => {
  const at = namedIn(
    doc.interactions,
    named,
    'interaction',
    one => one.id,
    one => one.name,
  );
  return nth(doc.interactions, at);
};
export const effectNamed = (doc: Doc, named: string): Effect => {
  const at = namedIn(
    doc.effects,
    named,
    'effect',
    one => one.id,
    one => one.name,
  );
  return nth(doc.effects, at);
};
/* The argument that names a prim of the scene. */
export function primArg(args: Args, name: string, optional = false): string | undefined {
  const value = args[name];
  if (optional && (value === undefined || value === null)) {
    return undefined;
  }
  if (typeof value === 'string' && (value.trim().startsWith('/') || (optional && !value.trim()))) {
    return value.trim();
  }
  throw new Error(`${name} is the path of a prim of the scene, as /World/Pump${optional ? '; "" takes it away' : ''}.`);
}
function secondsArg(args: Args): number | undefined {
  const value = numberArg(args, 'seconds');
  if (value !== undefined && (value < SHORTEST || value > LONGEST)) {
    throw new Error(`seconds is a number from ${SHORTEST} to ${LONGEST}.`);
  }
  return value;
}
/* The argument that is one of a few words. */
export function oneOf<T extends string>(args: Args, name: string, of: readonly T[], optional = false): T | undefined {
  const value = args[name];
  if (optional && (value === undefined || value === null)) {
    return undefined;
  }
  if (typeof value === 'string' && (of as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new Error(`${name} is one of ${of.join(', ')}.`);
}
function colourArg(args: Args): string | undefined {
  const value = args.colour;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && (!value.trim() || /^#[0-9a-fA-F]{6}$/.test(value.trim()))) {
    return value.trim().toLowerCase();
  }
  throw new Error('colour is a colour as #rrggbb; "" gives the effect its own colour.');
}
/* sets a member where a value is given, and takes it away where the value is empty */
function given<T extends object, K extends keyof T>(one: T, key: K, value: T[K] | '' | undefined): void {
  if (value === undefined) {
    return;
  }
  if (value === '') {
    drop(one, key);
  } else {
    one[key] = value;
  }
}
/* what a shot is told to be, where it is given */
export function setShot(shot: Shot, args: Args): void {
  const seconds = secondsArg(args);
  if (seconds !== undefined) {
    shot.seconds = seconds;
  }
  given(shot, 'camera', primArg(args, 'camera', true));
  given(shot, 'from', numberArg(args, 'from'));
  given(shot, 'to', numberArg(args, 'to'));
  if (typeof args.caption === 'string') {
    given(shot, 'caption', args.caption.trim());
  } else if (args.caption !== undefined && args.caption !== null) {
    throw new Error('caption is a text; "" takes it away.');
  }
  if (shot.to !== undefined && shot.from === undefined) {
    throw new Error('A shot that says the time code it runs to says the one it runs from as well.');
  }
}
/* the shots an effect is told to be drawn in, by their ids; none for all of them */
function shotsArg(doc: Doc, args: Args): string[] | undefined {
  if (args.shots === undefined || args.shots === null) {
    return undefined;
  }
  const ids = textsArg(args, 'shots').map(named => shotNamed(doc, named).id);
  return doc.shots.map(shot => shot.id).filter(id => ids.includes(id));
}
const sayShot = (doc: Doc, id: string | undefined): string => {
  const shot = doc.shots.find(one => one.id === id);
  return shot ? `"${shot.name}"` : 'a shot that is not there';
};

/** The story in words: its scene, its shots in their order with when each starts, its interactions and its effects,
    and what is wrong with it. */
export function describeStory(doc: Doc): string {
  const lines = [
    `The story of the scene ${doc.scene ? `"${doc.scene}"` : '(none named yet)'}: ${doc.shots.length} shots, ${Math.round(lengthOf(doc) * 100) / 100} seconds.`,
    '',
    'Storyline, the shots in their order:',
    ...(doc.shots.length ? [] : ['- none yet']),
    ...doc.shots.map((shot, index) => {
      const bits = [
        `id ${shot.id}`,
        `from ${Math.round((startOf(doc, shot.id) ?? 0) * 100) / 100} s for ${secondsOf(shot)} s`,
        shot.camera ? `through the camera ${shot.camera}` : 'through no camera of the scene',
        shot.from === undefined ? 'the scene stands still' : `time codes ${shot.from} to ${shot.to ?? shot.from}`,
        shot.caption ? `caption ${JSON.stringify(shot.caption)}` : '',
      ].filter(Boolean);
      return `${index + 1}. "${shot.name}" (${bits.join(', ')})`;
    }),
    '',
    'Interactions, what a click on a prim does:',
    ...(doc.interactions.length ? [] : ['- none yet']),
    ...doc.interactions.map(
      one =>
        `- "${one.name}" (id ${one.id}): a click on ${one.on || 'nothing yet'} ${one.does === 'go' ? `goes to the shot ${sayShot(doc, one.shot)}` : `says ${JSON.stringify(one.text ?? '')}`}`,
    ),
    '',
    'Effects, drawn on the scene:',
    ...(doc.effects.length ? [] : ['- none yet']),
    ...doc.effects.map(
      one =>
        `- "${one.name}" (id ${one.id}): ${effectLabel(one.kind)} at ${one.on || 'nothing yet'}${one.color ? `, colour ${one.color}` : ''}${one.size !== undefined ? `, size ${one.size}` : ''}, ${one.shots?.length ? `in the shots ${one.shots.map(id => sayShot(doc, id)).join(', ')}` : 'in every shot'}`,
    ),
  ];
  const wrong = findingsOf(doc);
  if (wrong.length) {
    lines.push('', 'What is wrong with it:', ...wrong.map(one => `- ${one.message}`));
  }
  return lines.join('\n');
}

export const SHOT = {
  type: 'string',
  description: 'A shot: its id, or its name where no other shot has that name.',
} as const;
export const SHOT_DETAILS = {
  seconds: { type: 'number', description: `How long it is shown, from ${SHORTEST} to ${LONGEST} seconds.` },
  camera: {
    type: 'string',
    description:
      'The camera of the scene it is seen through, by the path of its prim, as /World/Cameras/Overview; "" for the view as it is.',
  },
  from: {
    type: 'number',
    description: 'The time code of the scene it starts at; leave out for a scene that stands still.',
  },
  to: {
    type: 'number',
    description:
      'The time code of the scene it ends at; the scene moves from the one to the other while the shot shows.',
  },
  caption: { type: 'string', description: 'What is said under the picture while it shows; "" takes it away.' },
} as const;
export const PRIM = { type: 'string', description: 'The path of a prim of the scene, as /World/Pump.' } as const;
/* the colour, the size and the shots of an effect, where they are given */
export function setEffect(doc: Doc, one: Effect, args: Args): void {
  given(one, 'color', colourArg(args));
  const size = numberArg(args, 'size');
  if (size !== undefined) {
    if (!(size > 0) || size > 100) {
      throw new Error('size is a number above 0 and 100 at most.');
    }
    given(one, 'size', size === 1 ? '' : size);
  }
  const shots = shotsArg(doc, args);
  if (shots) {
    given(one, 'shots', shots.length ? shots : '');
  }
}
