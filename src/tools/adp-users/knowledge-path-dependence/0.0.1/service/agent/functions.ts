/* What the agent can do with a path dependency graph: its parts one by one here, a whole one and trying values in
   importing.ts. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { agentFunction, copyOf, textArg } from '../../../../../../core/platform/service/agent-kit';
import {
  addAfter,
  addGravity,
  addStep,
  addWay,
  attached,
  removeElements,
  setGravity,
  splitWay,
  turnRound,
  wayNamed,
  whyNotWay,
} from '../../format/operations';
import { STEP_BOX, arrange } from '../../format/places';
import { nth } from '../../../../../../core/platform/present';
import {
  FROM,
  GRAVITY,
  HAPPENED_AT,
  LOOKS,
  NAME,
  PATH,
  PLACE,
  STEP,
  STRENGTH,
  TO,
  VALUES,
  WHEN,
  made,
  percentArg,
  placeArg,
  pointArg,
  setTexts,
  setValues,
} from './arguments';
import { type Args, type Doc, gravityAt, pathAt, routeSaid, stepAt } from './describe';
import { importing } from './importing';

/* the text of an argument that names a step, where it is given */
const maybeStep = (doc: Doc, args: Args, name: string): number | undefined => {
  const named = textArg(args, name, true);
  return named ? stepAt(doc, named) : undefined;
};
/* a place that is given is meant, also over something that is there */
const settle = (one: { x: number; y: number }, args: Args): boolean => {
  const place = placeArg(args);
  Object.assign(one, place);
  return Object.keys(place).length > 0;
};

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  agentFunction<Doc>(
    'add_step',
    'Adds a step. With from, a path leads to it from that step, and pull, distance and happened are of that path; without it a path begins here. Without x and y it finds a place.',
    { name: NAME, from: FROM, when: WHEN, ...VALUES, happened: HAPPENED_AT, ...LOOKS, ...PLACE },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const [name, from, at] = [textArg(args, 'name'), maybeStep(doc, args, 'from'), pointArg(args)];
      const lowest = Math.max(-STEP_BOX.height * 2, ...doc.steps.map(step => step.y));
      const element =
        from === undefined
          ? addStep(doc, at ?? { x: 0, y: lowest + STEP_BOX.height * 2 }, name)
          : addAfter(doc, from, at, name);
      setTexts(doc, element, args);
      const step = nth(doc.steps, made(element));
      settle(step, args);
      if (from !== undefined) {
        setValues(doc, doc.ways.length - 1, args);
      } else if (args.pull !== undefined || args.distance !== undefined || args.happened !== undefined) {
        throw new Error('pull, distance and happened are of the path that leads to the step: give from as well.');
      }
      return {
        document: doc,
        said: `Added the step "${step.name}" (id ${step.id}). ${routeSaid(doc)}`,
        label: `Add ${step.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_step',
    'Changes a step: its name, when it was, its note, its icon or its place on the canvas. What is not given stays.',
    { step: STEP, name: NAME, when: WHEN, ...LOOKS, ...PLACE },
    ['step'],
    (before, args) => {
      const doc = copyOf(before);
      const at = stepAt(doc, textArg(args, 'step'));
      const step = nth(doc.steps, at);
      const was = step.name;
      const [texts, moved] = [setTexts(doc, `s.${at}`, args), settle(step, args)];
      if (!texts && !moved) {
        throw new Error('Say what to change: name, when, note, icon, x or y.');
      }
      return { document: doc, said: `Changed the step "${was}".`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'add_path',
    'Leads a path from one step to another, with its door. A step can have several, which are alternatives to each other.',
    { from: FROM, to: TO, name: NAME, ...VALUES, happened: HAPPENED_AT, ...LOOKS },
    ['from', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [stepAt(doc, textArg(args, 'from')), stepAt(doc, textArg(args, 'to'))];
      const why = whyNotWay(doc, nth(doc.steps, from).id, nth(doc.steps, to).id);
      if (why) {
        throw new Error(why);
      }
      const had = doc.ways.length;
      const element = addWay(doc, from, to);
      if (doc.ways.length === had) {
        throw new Error(`A path leads there already: change it with change_path.`);
      }
      setTexts(doc, element, args);
      setValues(doc, made(element), args);
      const called = wayNamed(doc, nth(doc.ways, made(element)));
      return { document: doc, said: `Added the path "${called}". ${routeSaid(doc)}`, label: `Add ${called}` };
    },
  ),
  agentFunction<Doc>(
    'change_path',
    'Changes a path: what happened at its door, its pull, its distance, its name, note or icon, or the steps it joins. What is not given stays; an empty name takes the name away.',
    {
      path: PATH,
      from: FROM,
      to: TO,
      ...VALUES,
      happened: HAPPENED_AT,
      name: NAME,
      ...LOOKS,
      new_from: { ...STEP, description: 'Another step for it to begin at.' },
      new_to: { ...STEP, description: 'Another step for it to lead to.' },
      turn_round: { type: 'boolean', description: 'true to let it lead the other way.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const at = pathAt(doc, args);
      const way = nth(doc.ways, at);
      const was = wayNamed(doc, way);
      const [from, to] = [maybeStep(doc, args, 'new_from'), maybeStep(doc, args, 'new_to')];
      const ends = {
        ...(from === undefined ? {} : { from: nth(doc.steps, from).id }),
        ...(to === undefined ? {} : { to: nth(doc.steps, to).id }),
      };
      const why = Object.keys(ends).length ? whyNotWay(doc, ends.from ?? way.from, ends.to ?? way.to) : null;
      if (why) {
        throw new Error(why);
      }
      const [values, texts] = [setValues(doc, at, args, ends), setTexts(doc, `w.${at}`, args)];
      if (args.turn_round === true) {
        turnRound(doc, at);
      } else if (!values && !texts) {
        throw new Error(
          'Say what to change: pull, distance, happened, name, note, icon, new_from, new_to or turn_round.',
        );
      }
      return { document: doc, said: `Changed the path "${was}". ${routeSaid(doc)}`, label: `Change ${was}` };
    },
  ),
  agentFunction<Doc>(
    'add_step_on_path',
    'Puts a new step on a path: the path then leads to it, and another goes on from there to where it led.',
    { path: PATH, from: FROM, to: TO, name: NAME },
    ['name'],
    (before, args) => {
      const doc = copyOf(before);
      const step = nth(doc.steps, made(splitWay(doc, pathAt(doc, args))));
      step.name = textArg(args, 'name');
      return {
        document: doc,
        said: `Added the step "${step.name}" (id ${step.id}) on the path. ${routeSaid(doc)}`,
        label: `Add ${step.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'add_gravity',
    'Adds something that holds everybody on the path from a step on, as a habit, a skill, an investment, a standard or a law.',
    { name: NAME, step: STEP, strength: STRENGTH, ...LOOKS, ...PLACE },
    ['name', 'step'],
    (before, args) => {
      const doc = copyOf(before);
      const element = addGravity(doc, stepAt(doc, textArg(args, 'step')), pointArg(args), textArg(args, 'name'));
      const one = nth(doc.gravity, made(element));
      setTexts(doc, element, args);
      settle(one, args);
      one.strength = percentArg(args, 'strength') ?? one.strength;
      return {
        document: doc,
        said: `Added "${one.name}" (id ${one.id}) with strength ${one.strength}. ${routeSaid(doc)}`,
        label: `Add ${one.name}`,
      };
    },
  ),
  agentFunction<Doc>(
    'change_gravity',
    'Changes something that gives gravity: its strength, the step it does so from, its name, note, icon or place on the canvas. What is not given stays.',
    { gravity: GRAVITY, strength: STRENGTH, step: STEP, name: NAME, ...LOOKS, ...PLACE },
    ['gravity'],
    (before, args) => {
      const doc = copyOf(before);
      const at = gravityAt(doc, textArg(args, 'gravity'));
      const one = nth(doc.gravity, at);
      const was = one.name;
      const [strength, step] = [percentArg(args, 'strength'), maybeStep(doc, args, 'step')];
      const [texts, moved] = [setTexts(doc, `g.${at}`, args), settle(one, args)];
      if (strength === undefined && step === undefined && !texts && !moved) {
        throw new Error('Say what to change: strength, step, name, note, icon, x or y.');
      }
      setGravity(doc, at, {
        ...(strength === undefined ? {} : { strength }),
        ...(step === undefined ? {} : { step: nth(doc.steps, step).id }),
      });
      return { document: doc, said: `Changed "${was}". ${routeSaid(doc)}`, label: `Change ${was}` };
    },
  ),
  ...importing,
  agentFunction<Doc>(
    'remove_element',
    'Takes one part away: a step, a path or something that gives gravity. A step goes with the paths and the gravity of it.',
    { step: STEP, path: PATH, from: FROM, to: TO, gravity: GRAVITY },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const [element, called] = removed(doc, args);
      const going = attached(doc, element);
      removeElements(doc, [element]);
      return {
        document: doc,
        said: `Took ${called} away${going ? `, with ${going} path${going === 1 ? '' : 's'} and gravity of it` : ''}. ${routeSaid(doc)}`,
        label: `Remove ${called}`,
      };
    },
  ),
  agentFunction<Doc>(
    'set_layout',
    'Tidies the canvas up, as Tidy Up does for a person: the main path in a straight line from left to right, and what leads away from it above and below.',
    {},
    [],
    before => {
      const doc = copyOf(before);
      arrange(doc);
      return { document: doc, said: 'Tidied the canvas up.', label: 'Tidy up' };
    },
  ),
];

/* the one part the arguments of remove_element name, and what it is called */
function removed(doc: Doc, args: Args): [element: string, called: string] {
  const given = ['step', 'path', 'from', 'to', 'gravity'].filter(one => textArg(args, one, true)).join(' ');
  if (given === 'step') {
    const at = stepAt(doc, textArg(args, 'step'));
    return [`s.${at}`, `"${nth(doc.steps, at).name}"`];
  }
  if (given === 'gravity') {
    const at = gravityAt(doc, textArg(args, 'gravity'));
    return [`g.${at}`, `"${nth(doc.gravity, at).name}"`];
  }
  if (given === 'path' || given === 'from to') {
    const at = pathAt(doc, args);
    return [`w.${at}`, `the path "${wayNamed(doc, nth(doc.ways, at))}"`];
  }
  throw new Error('Name one part: a step, a path (or from and to), or something that gives gravity.');
}
