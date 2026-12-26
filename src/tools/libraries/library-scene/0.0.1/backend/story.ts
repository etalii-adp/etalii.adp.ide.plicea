/* What the service of the Scene Story is made of: what it offers the agent a person set, the story in words and the
   functions that change it as a person does on the page; what is wrong with its file, with the scene it names read
   beside it, so that a shot through a camera the scene does not have is a Problem; and how it is shared by a
   collaboration (spec 102): each shot, interaction and effect an object of its own, known by its id, and the scene it
   names one object more, so that two people who each add a shot both keep theirs. Nothing here reads a disk or
   draws. */
import type { AgentForm, AgentFunction } from '../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  namedIn,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../core/platform/service/agent-kit';
import type { TextForm } from '../../../../../core/platform/disk';
import type { Finding, FindingChecks } from '../../../../../core/platform/service/statement';
import type { Lines, Shared, Sharing, SharingKit } from '../../../../ide/ide-collaboration/0.0.1/public';
import { isShortGuid, newShortGuid } from '../../../../../core/platform/ids';
import { drop } from '../../../../../core/platform/drop';
import {
  addEffect,
  addInteraction,
  addShot,
  DOES,
  EFFECT_LABELS,
  EFFECTS,
  emptyStory,
  findingsOf,
  isStory,
  leavesFolder,
  lengthOf,
  LONGEST,
  moveShot,
  removeEntries,
  secondsOf,
  SHORTEST,
  startOf,
  storyOf,
  VERSION,
  type Does,
  type Effect,
  type EffectKind,
  type Interaction,
  type SceneKnown,
  type Shot,
  type StoryDocument,
} from '../story/document';
import { eachPrim, readUsd } from '../usd/read';
import { timingOf } from '../usd/xform';
import { storyMeta } from './meta';

type Doc = StoryDocument;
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

const shotNamed = (doc: Doc, named: string): Shot => {
  const at = namedIn(
    doc.shots,
    named,
    'shot',
    one => one.id,
    one => one.name,
  );
  return doc.shots[at] as Shot;
};
const interactionNamed = (doc: Doc, named: string): Interaction => {
  const at = namedIn(
    doc.interactions,
    named,
    'interaction',
    one => one.id,
    one => one.name,
  );
  return doc.interactions[at] as Interaction;
};
const effectNamed = (doc: Doc, named: string): Effect => {
  const at = namedIn(
    doc.effects,
    named,
    'effect',
    one => one.id,
    one => one.name,
  );
  return doc.effects[at] as Effect;
};
function primArg(args: Args, name: string, optional = false): string | undefined {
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
function oneOf<T extends string>(args: Args, name: string, of: readonly T[], optional = false): T | undefined {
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
  const value = args.color;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'string' && (!value.trim() || /^#[0-9a-fA-F]{6}$/.test(value.trim()))) {
    return value.trim().toLowerCase();
  }
  throw new Error('color is a colour as #rrggbb; "" gives the effect its own colour.');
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
function setShot(shot: Shot, args: Args): void {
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
        `- "${one.name}" (id ${one.id}): ${EFFECT_LABELS[one.kind] ?? one.kind} at ${one.on || 'nothing yet'}${one.color ? `, colour ${one.color}` : ''}${one.size !== undefined ? `, size ${one.size}` : ''}, ${one.shots?.length ? `in the shots ${one.shots.map(id => sayShot(doc, id)).join(', ')}` : 'in every shot'}`,
    ),
  ];
  const wrong = findingsOf(doc);
  if (wrong.length) {
    lines.push('', 'What is wrong with it:', ...wrong.map(one => `- ${one.message}`));
  }
  return lines.join('\n');
}

const SHOT = { type: 'string', description: 'A shot: its id, or its name where no other shot has that name.' } as const;
const SHOT_DETAILS = {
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
const PRIM = { type: 'string', description: 'The path of a prim of the scene, as /World/Pump.' } as const;

const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>('read_story', 'Reads the story: its scene, shots, interactions and effects.', {}, [], doc => ({
    said: describeStory(doc),
  })),
  agentFunction<Doc>(
    'set_scene',
    'Says which USD scene (.usda) the story is about, by the path of its file from the folder the story is in.',
    { scene: { type: 'string', description: 'The path of the file, as substation.usda or scenes/yard.usda.' } },
    ['scene'],
    (before, args) => {
      const doc = copyOf(before);
      const scene = textArg(args, 'scene');
      if (leavesFolder(scene)) {
        throw new Error('scene is a file in the folder of the story or under it.');
      }
      doc.scene = scene;
      return { document: doc, said: `The story is about ${scene}.`, label: 'Set the scene' };
    },
  ),
  agentFunction<Doc>(
    'add_shot',
    'Adds a shot to the storyline: what is shown for some seconds, through a camera of the scene, while the scene stands still or moves between two time codes.',
    {
      name: { type: 'string', description: 'What it is called.' },
      ...SHOT_DETAILS,
      after: { ...SHOT, description: 'The shot it comes after; at the end where none is given.' },
    },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const after = textArg(args, 'after', true);
      const key = addShot(doc, { name: textArg(args, 'name') }, after ? shotNamed(doc, after).id : undefined);
      const shot = doc.shots.find(one => key.endsWith(one.id)) as Shot;
      setShot(shot, args);
      return {
        document: doc,
        said: `Added the shot "${shot.name}" (id ${shot.id}), shown for ${secondsOf(shot)} s from ${startOf(doc, shot.id) ?? 0} s.`,
        label: `Add ${shot.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_shot',
    'Changes a shot: its name, how long it is shown, its camera, its time codes or its caption. What is not given stays.',
    { shot: SHOT, name: { type: 'string', description: 'Its new name.' }, ...SHOT_DETAILS },
    ['shot'],
    (before, args) => {
      const doc = copyOf(before);
      const shot = shotNamed(doc, textArg(args, 'shot'));
      const name = textArg(args, 'name', true);
      if (name) {
        shot.name = name;
      }
      setShot(shot, args);
      return { document: doc, said: `Changed the shot "${shot.name}".`, label: `Change ${shot.name}` };
    },
  ),
  agentFunction<Doc>(
    'move_shot',
    'Moves a shot to another place in the storyline.',
    { shot: SHOT, place: { type: 'integer', description: 'Its new place, counted from 1.' } },
    ['shot', 'place'],
    (before, args) => {
      const doc = copyOf(before);
      const shot = shotNamed(doc, textArg(args, 'shot'));
      const place = numberArg(args, 'place', true);
      if (place === undefined || place < 1 || place > doc.shots.length) {
        throw new Error(`place is a whole number from 1 to ${doc.shots.length}.`);
      }
      let at = doc.shots.indexOf(shot);
      while (at !== place - 1 && moveShot(doc, shot.id, at < place - 1 ? 1 : -1)) {
        at += at < place - 1 ? 1 : -1;
      }
      return { document: doc, said: `"${shot.name}" is shot ${place} now.`, label: `Move ${shot.name}` };
    },
  ),
  agentFunction<Doc>(
    'remove_shot',
    'Takes a shot away. An interaction that went to it goes nowhere, and an effect drawn in it alone is drawn in every shot.',
    { shot: SHOT },
    ['shot'],
    (before, args) => {
      const doc = copyOf(before);
      const shot = shotNamed(doc, textArg(args, 'shot'));
      removeEntries(doc, [`shots/${shot.id}`]);
      return { document: doc, said: `Removed the shot "${shot.name}".`, label: `Remove ${shot.name}` };
    },
  ),
  agentFunction<Doc>(
    'add_interaction',
    'Adds an interaction: what a click on a prim of the scene, or on anything under it, does. It goes to a shot, or it says a text under the picture.',
    {
      name: { type: 'string', description: 'What it is called.' },
      on: PRIM,
      does: { type: 'string', enum: [...DOES], description: 'go: it goes to a shot; say: it says a text.' },
      shot: { ...SHOT, description: 'The shot it goes to, where it goes to one.' },
      text: { type: 'string', description: 'What it says, where it says a text.' },
    },
    ['name', 'on', 'does'],
    (before, args) => {
      const doc = copyOf(before);
      const does = oneOf<Does>(args, 'does', DOES) as Does;
      const says: Partial<Interaction> = { name: textArg(args, 'name'), on: primArg(args, 'on') as string, does };
      if (does === 'go') {
        says.shot = shotNamed(doc, textArg(args, 'shot')).id;
      } else {
        says.text = textArg(args, 'text');
      }
      const key = addInteraction(doc, says);
      const made = doc.interactions.find(one => key.endsWith(one.id)) as Interaction;
      return {
        document: doc,
        said: `Added the interaction "${made.name}" (id ${made.id}).`,
        label: `Add ${made.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_interaction',
    'Changes an interaction: its name, the prim that is clicked, or what the click does. What is not given stays.',
    {
      interaction: { type: 'string', description: 'An interaction: its id, or its name where no other has that name.' },
      name: { type: 'string', description: 'Its new name.' },
      on: PRIM,
      does: { type: 'string', enum: [...DOES], description: 'go: it goes to a shot; say: it says a text.' },
      shot: { ...SHOT, description: 'The shot it goes to.' },
      text: { type: 'string', description: 'What it says.' },
    },
    ['interaction'],
    (before, args) => {
      const doc = copyOf(before);
      const one = interactionNamed(doc, textArg(args, 'interaction'));
      const name = textArg(args, 'name', true);
      if (name) {
        one.name = name;
      }
      const on = primArg(args, 'on', true);
      if (on) {
        one.on = on;
      }
      one.does = oneOf<Does>(args, 'does', DOES, true) ?? one.does;
      const shot = textArg(args, 'shot', true);
      const text = textArg(args, 'text', true);
      if (one.does === 'go') {
        delete one.text;
        one.shot = shot ? shotNamed(doc, shot).id : one.shot;
        if (!one.shot) {
          throw new Error('An interaction that goes to a shot names the shot (shot).');
        }
      } else {
        delete one.shot;
        one.text = text || one.text;
        if (!one.text) {
          throw new Error('An interaction that says a text has the text (text).');
        }
      }
      return { document: doc, said: `Changed the interaction "${one.name}".`, label: `Change ${one.name}` };
    },
  ),
  agentFunction<Doc>(
    'remove_interaction',
    'Takes an interaction away.',
    {
      interaction: { type: 'string', description: 'An interaction: its id, or its name where no other has that name.' },
    },
    ['interaction'],
    (before, args) => {
      const doc = copyOf(before);
      const one = interactionNamed(doc, textArg(args, 'interaction'));
      removeEntries(doc, [`interactions/${one.id}`]);
      return { document: doc, said: `Removed the interaction "${one.name}".`, label: `Remove ${one.name}` };
    },
  ),
  agentFunction<Doc>(
    'add_effect',
    'Adds an effect, drawn on the scene at a prim: smoke that rises from it, sparks that fly from it, a glow around it or a pulse on the ground under it. It is drawn in every shot, or in the shots that are named.',
    {
      name: { type: 'string', description: 'What it is called.' },
      kind: { type: 'string', enum: [...EFFECTS], description: 'What is drawn.' },
      on: PRIM,
      color: { type: 'string', description: 'Its colour as #rrggbb; its own where none is given.' },
      size: { type: 'number', description: 'How large it is: 1 for as it comes, above 0 and 100 at most.' },
      shots: {
        type: 'array',
        items: { type: 'string' },
        description: 'The shots it is drawn in, by id or name; every shot where none is given.',
      },
    },
    ['name', 'kind', 'on'],
    (before, args) => {
      const doc = copyOf(before);
      const key = addEffect(doc, {
        name: textArg(args, 'name'),
        kind: oneOf<EffectKind>(args, 'kind', EFFECTS) as EffectKind,
        on: primArg(args, 'on') as string,
      });
      const made = doc.effects.find(one => key.endsWith(one.id)) as Effect;
      setEffect(doc, made, args);
      return { document: doc, said: `Added the effect "${made.name}" (id ${made.id}).`, label: `Add ${made.name}` };
    },
  ),
  agentFunction<Doc>(
    'change_effect',
    'Changes an effect: its name, its kind, the prim it is drawn at, its colour, its size or the shots it is drawn in. What is not given stays.',
    {
      effect: { type: 'string', description: 'An effect: its id, or its name where no other has that name.' },
      name: { type: 'string', description: 'Its new name.' },
      kind: { type: 'string', enum: [...EFFECTS], description: 'What is drawn.' },
      on: PRIM,
      color: { type: 'string', description: 'Its colour as #rrggbb; "" gives it its own.' },
      size: { type: 'number', description: 'How large it is: 1 for as it comes.' },
      shots: {
        type: 'array',
        items: { type: 'string' },
        description: 'The shots it is drawn in, by id or name; an empty list for every shot.',
      },
    },
    ['effect'],
    (before, args) => {
      const doc = copyOf(before);
      const one = effectNamed(doc, textArg(args, 'effect'));
      const name = textArg(args, 'name', true);
      if (name) {
        one.name = name;
      }
      one.kind = oneOf<EffectKind>(args, 'kind', EFFECTS, true) ?? one.kind;
      const on = primArg(args, 'on', true);
      if (on) {
        one.on = on;
      }
      setEffect(doc, one, args);
      return { document: doc, said: `Changed the effect "${one.name}".`, label: `Change ${one.name}` };
    },
  ),
  agentFunction<Doc>(
    'remove_effect',
    'Takes an effect away.',
    { effect: { type: 'string', description: 'An effect: its id, or its name where no other has that name.' } },
    ['effect'],
    (before, args) => {
      const doc = copyOf(before);
      const one = effectNamed(doc, textArg(args, 'effect'));
      removeEntries(doc, [`effects/${one.id}`]);
      return { document: doc, said: `Removed the effect "${one.name}".`, label: `Remove ${one.name}` };
    },
  ),
];
/* the colour, the size and the shots of an effect, where they are given */
function setEffect(doc: Doc, one: Effect, args: Args): void {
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

/** What the Scene Story offers the agent, with how the tool reads and writes its file. */
export const storyAgent = (text: StoryText): AgentForm<Doc> => ({
  name: 'scene_story',
  about:
    'The story of a 3D scene: what a person is shown of a USD scene, in which order, and what they can click. It is a file of its own beside the scene (.usda), which it names and never changes. Its storyline is a list of shots: each is shown for some seconds through a camera of the scene, while the scene stands still or moves between two time codes, with a caption under the picture. An interaction says what a click on a prim does: it goes to a shot, or says a text. An effect is drawn on the scene at a prim: smoke, sparks, a glow or a pulse, in every shot or in some. Prims and cameras are named by their paths in the scene, as /World/Pump; read the scene with its own tool to know them. Read a story before you change it, and name a shot, an interaction or an effect by its id where you can.',
  read: source => {
    const held: unknown = source.trim() ? text.read(source) : emptyStory();
    if (!isStory(held)) {
      throw new Error('A scene story names its scene and holds shots, interactions and effects.');
    }
    return storyOf(held);
  },
  write: text.write,
  describe: describeStory,
  functions: withMeta(functions, storyMeta),
});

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
