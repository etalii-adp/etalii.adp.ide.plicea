/* What Switching plan offers the agent: the document in words, and the functions that change it as a person does on the page.
   Each parameter has a type and a description, and withMeta gives each function its title and what calling it does. */
import { nth } from '../../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  namedIn,
  numberArg,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import type { Step, ToolDocument } from '../../document';
import { addStep, moveStep, removeStep, setStep } from '../../model/edits';
import { findingsOf } from '../../model/findings';

const STEP = { type: 'string', description: 'The step, by its name or its id.' } as const;
const NAME = { type: 'string', description: 'What the step is called.' } as const;
const PLACE = { type: 'string', description: 'Where it is done, as a substation and its bay.' } as const;
const DONE = { type: 'boolean', description: 'Whether it is done.' } as const;
const ABOUT = { type: 'string', description: 'What to watch for, in a sentence or two.' } as const;

const stepOf = (doc: ToolDocument, named: string): Step =>
  nth(
    doc.steps,
    namedIn(
      doc.steps,
      named,
      'step',
      one => one.id,
      one => one.name,
      'steps',
    ),
  );

export function describe(doc: ToolDocument): string {
  const steps = doc.steps.map(
    (one, at) =>
      `${at + 1}. "${one.name}" (id ${one.id})${one.place ? `, at ${one.place}` : ''}${one.done ? ', done' : ''}${one.about ? `: ${one.about}` : ''}`,
  );
  return ['Steps (' + doc.steps.length + '):', ...steps, ...findingsOf(doc).map(one => 'Wrong: ' + one)].join('\n');
}

const functions: ReadonlyArray<AgentFunction<ToolDocument>> = [
  agentFunction(
    'add_step',
    'Adds a step at the end.',
    { name: NAME, place: PLACE, about: ABOUT },
    ['name'],
    (before, args) => {
      const document = copyOf(before);
      const { id, name } = addStep(
        document,
        textArg(args, 'name'),
        textArg(args, 'about', true),
        textArg(args, 'place', true),
      );
      return { document, said: 'Added "' + name + '" (id ' + id + ').', label: 'Add Step' };
    },
  ),
  agentFunction(
    'set_step',
    'Gives a step another name or says where it is done, what to watch for or that it is done. What is left out stays as it is.',
    { step: STEP, name: NAME, place: PLACE, about: ABOUT, done: DONE },
    ['step'],
    (before, args) => {
      const document = copyOf(before);
      const { id } = stepOf(document, textArg(args, 'step'));
      setStep(document, id, {
        ...(args.name === undefined ? {} : { name: textArg(args, 'name') }),
        ...(args.place === undefined ? {} : { place: textArg(args, 'place', true) }),
        ...(typeof args.done === 'boolean' ? { done: args.done } : {}),
        ...(args.about === undefined ? {} : { about: textArg(args, 'about', true) }),
      });
      return { document, said: 'Changed it: "' + stepOf(document, id).name + '".', label: 'Change Step' };
    },
  ),
  agentFunction(
    'move_step',
    'Moves a step to another turn in the list.',
    { step: STEP, to: { type: 'integer', minimum: 1, description: 'The turn it gets, counted from 1.' } },
    ['step', 'to'],
    (before, args) => {
      const document = copyOf(before);
      const { id, name } = stepOf(document, textArg(args, 'step'));
      moveStep(document, id, (numberArg(args, 'to', true) ?? 1) - 1);
      return { document, said: 'Moved "' + name + '".', label: 'Move Step' };
    },
  ),
  agentFunction('remove_step', 'Removes a step.', { step: STEP }, ['step'], (before, args) => {
    const document = copyOf(before);
    const { id, name } = stepOf(document, textArg(args, 'step'));
    removeStep(document, id);
    return { document, said: 'Removed "' + name + '".', label: 'Remove Step' };
  }),
];

export const agent: AgentForm<ToolDocument> = {
  name: 'switchingplan',
  about: 'Writes down the steps that take a part of the grid out of service and back, in the order they are done.',
  read: source => form.text.read(source) as ToolDocument,
  write: (doc, was) => form.text.write(doc, was),
  describe,
  functions: withMeta(functions, {
    add_step: {
      title: 'Add a step',
      effect: { does: 'adds' },
      examples: [{ name: 'Open the feeder breaker', place: 'Substation Noord, bay 4' }],
    },
    set_step: {
      title: 'Change a step',
      effect: { does: 'changes' },
      examples: [{ step: 'Open the feeder breaker', done: true }],
    },
    move_step: {
      title: 'Move a step',
      effect: { does: 'changes' },
      examples: [{ step: 'Open the feeder breaker', to: 2 }],
    },
    remove_step: {
      title: 'Remove a step',
      effect: { does: 'removes' },
      examples: [{ step: 'Open the feeder breaker' }],
    },
  }),
};
