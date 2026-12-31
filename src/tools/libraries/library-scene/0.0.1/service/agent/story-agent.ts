/* The functions the agent changes the story of a scene with. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  PRIM,
  SHOT,
  SHOT_DETAILS,
  type StoryText,
  describeStory,
  effectNamed,
  interactionNamed,
  oneOf,
  primArg,
  setEffect,
  setShot,
  shotNamed,
} from '../describe-story';
import { agentFunction, copyOf, numberArg, textArg, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { leavesFolder } from '../../story/findings';
import {
  DOES,
  type Does,
  EFFECTS,
  type Effect,
  type EffectKind,
  type Interaction,
  type Shot,
  addEffect,
  addInteraction,
  addShot,
  emptyStory,
  isStory,
  moveShot,
  removeEntries,
  secondsOf,
  startOf,
  storyOf,
} from '../../story/document';
import { storyMeta } from './meta';
import { stated } from '../../../../../../core/platform/fields';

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
      const says: Partial<Interaction> = stated({ name: textArg(args, 'name'), on: primArg(args, 'on'), does });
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
      colour: { type: 'string', description: 'Its color as #rrggbb; its own where none is given.' },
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
    'Changes an effect: its name, its kind, the prim it is drawn at, its color, its size or the shots it is drawn in. What is not given stays.',
    {
      effect: { type: 'string', description: 'An effect: its id, or its name where no other has that name.' },
      name: { type: 'string', description: 'Its new name.' },
      kind: { type: 'string', enum: [...EFFECTS], description: 'What is drawn.' },
      on: PRIM,
      colour: { type: 'string', description: 'Its color as #rrggbb; "" gives it its own.' },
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

/** What the Scene story offers the agent, with how the tool reads and writes its file. */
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
