/* What a tool whose document is a diagram of steps offers the agent a person set (src/core/platform/service/agent.ts): its
   steps with what each does and where it leads, and the functions that add, change, join and take them away, as a person
   does on the diagram and in the Properties. */
import { nth } from '../../../../../core/platform/present';
import type { AgentForm, AgentFunction } from '../../../../../core/platform/service/agent';
import {
  copyOf,
  agentFunction as fn,
  namedIn,
  numberArg,
  textArg,
  withMeta,
} from '../../../../../core/platform/service/agent-kit';
import { STEP_FLAGS, type FlowDocument, type Step, type StepKind } from '../flow/document';
import { addStep, connect, disconnect, removeElements, setStep, stepElement } from '../flow/edits';
import type { AgentOf } from './agent-of';

type Args = Readonly<Record<string, unknown>>;
const STEP = { type: 'string', description: 'The step, by its name or its id.' } as const;
const NAME = { type: 'string', description: 'What the step is called.' } as const;
const X = { type: 'number', minimum: 0, description: 'Its column of the grid, from 0 at the left.' } as const;
const Y = { type: 'number', minimum: 0, description: 'Its row of the grid, from 0 at the top.' } as const;
const SAID = {
  about: { type: 'string', description: 'What the step does, in a sentence or two; "" for nothing.' },
  on_error: { type: 'string', description: 'What happens where it fails; "" for nothing said.' },
  retries: { type: 'integer', minimum: 0, description: 'How often it is tried again.' },
  timeout: { type: 'string', description: 'How long it may take, as "5 min"; "" for nothing said.' },
  mark: { type: 'string', enum: ['', ...STEP_FLAGS], description: 'new, err for one with an error, or "" for none.' },
} as const;

const placeOf = (doc: FlowDocument, named: string): number =>
  namedIn(
    doc.nodes,
    named,
    'step',
    one => one.id,
    one => one.n,
  );
/* says what was given of a step, and leaves the rest as it is */
function say(doc: FlowDocument, at: number, args: Args): void {
  const text = (name: string): string | undefined => (args[name] === undefined ? undefined : textArg(args, name, true));
  const [about, onError, timeout, mark] = [text('about'), text('on_error'), text('timeout'), text('mark')];
  const retries = numberArg(args, 'retries', true);
  setStep(doc, at, {
    ...(about === undefined ? {} : { about }),
    ...(onError === undefined ? {} : { onError }),
    ...(timeout === undefined ? {} : { timeout }),
    ...(mark === undefined ? {} : { mark: mark as Step['f'] | '' }),
    ...(retries === undefined ? {} : { retries }),
  });
}
/* refuses a name another step has: two of one name cannot be told apart */
function free(doc: FlowDocument, name: string, own = -1): void {
  if (doc.nodes.some((one, at) => at !== own && one.n.toLowerCase() === name.toLowerCase())) {
    throw new Error(`There is a step called "${name}" already.`);
  }
}

const functionsOf = (types: readonly StepKind[]): ReadonlyArray<AgentFunction<FlowDocument>> => {
  const TYPE = { type: 'string', enum: types, description: 'What type of step it is.' } as const;
  return [
    fn(
      'add_step',
      'Adds a step, behind another with an arrow from it, or at a place of the grid without one.',
      { name: NAME, type: TYPE, after: STEP, x: X, y: Y, ...SAID },
      ['name', 'type'],
      (before, args) => {
        const document = copyOf(before);
        const name = textArg(args, 'name');
        free(document, name);
        const [after, x, y] = [textArg(args, 'after', true), numberArg(args, 'x'), numberArg(args, 'y')];
        const behind = after ? placeOf(document, after) : undefined;
        const placed = x !== undefined || y !== undefined || behind === undefined;
        const column = Math.max(-1, ...document.nodes.map(one => one.x)) + 1;
        const made = addStep(document, textArg(args, 'type') as StepKind, {
          name,
          ...(placed ? { at: { x: x ?? column, y: y ?? 0 } } : { after: behind }),
        });
        if (placed && behind !== undefined) {
          connect(document, behind, made);
        }
        say(document, made, args);
        return { document, said: `Added "${name}" (id ${nth(document.nodes, made).id}).`, label: 'Add Step' };
      },
    ),
    fn(
      'set_step',
      'Changes a step: its name, its type, its place or what is said of it. What is left out stays as it is.',
      { step: STEP, name: NAME, type: TYPE, x: X, y: Y, ...SAID },
      ['step'],
      (before, args) => {
        const document = copyOf(before);
        const at = placeOf(document, textArg(args, 'step'));
        const [name, type] = [textArg(args, 'name', true), textArg(args, 'type', true)];
        if (name) {
          free(document, name, at);
        }
        setStep(document, at, { ...(name ? { name } : {}), ...(type ? { type: type as StepKind } : {}) });
        say(document, at, args);
        const step = nth(document.nodes, at);
        step.x = numberArg(args, 'x') ?? step.x;
        step.y = numberArg(args, 'y') ?? step.y;
        return { document, said: `Changed "${step.n}".`, label: 'Change Step' };
      },
    ),
    fn('remove_step', 'Removes a step with the arrows from and to it.', { step: STEP }, ['step'], (before, args) => {
      const document = copyOf(before);
      const at = placeOf(document, textArg(args, 'step'));
      const { n } = nth(document.nodes, at);
      removeElements(document, [stepElement(at)]);
      return { document, said: `Removed "${n}".`, label: 'Remove Step' };
    }),
    fn(
      'connect_steps',
      'Draws an arrow from one step to the step that comes after it.',
      { from: STEP, to: STEP },
      ['from', 'to'],
      (before, args) => {
        const document = copyOf(before);
        const [from, to] = [placeOf(document, textArg(args, 'from')), placeOf(document, textArg(args, 'to'))];
        if (connect(document, from, to) === undefined) {
          throw new Error(from === to ? 'A step does not lead to itself.' : 'That arrow is there already.');
        }
        return {
          document,
          said: `"${nth(document.nodes, from).n}" leads to "${nth(document.nodes, to).n}".`,
          label: 'Connect Steps',
        };
      },
    ),
    fn(
      'disconnect_steps',
      'Removes the arrow from one step to another.',
      { from: STEP, to: STEP },
      ['from', 'to'],
      (before, args) => {
        const document = copyOf(before);
        const [from, to] = [placeOf(document, textArg(args, 'from')), placeOf(document, textArg(args, 'to'))];
        if (!document.edges.some(edge => edge[0] === from && edge[1] === to)) {
          throw new Error('There is no such arrow.');
        }
        disconnect(document, from, to);
        return { document, said: 'Removed the arrow.', label: 'Remove Arrow' };
      },
    ),
  ];
};

function describe(doc: FlowDocument): string {
  const named = (at: number): string => `"${doc.nodes[at]?.n ?? 'no such step'}"`;
  const lines = doc.nodes.map((step, at) => {
    const leads = doc.edges.filter(edge => edge[0] === at).map(edge => named(edge[1]));
    const said = [
      step.about,
      step.onError && `on error: ${step.onError}`,
      step.retries === undefined ? '' : `retries: ${step.retries}`,
      step.timeout && `timeout: ${step.timeout}`,
      step.f && `marked ${step.f}`,
    ].filter(Boolean);
    const id = step.id ? `, id ${step.id}` : '';
    return `- "${step.n}" (${step.t}, column ${step.x}, row ${step.y}${id}) leads to ${leads.join(', ') || 'nothing'}${said.length ? `; ${said.join('; ')}` : ''}`;
  });
  return [`Steps (${doc.nodes.length}):`, ...lines].join('\n');
}

/** What a tool whose document is a diagram of steps of these types offers the agent. */
export const flowAgent = ({
  name,
  about,
  file,
  types,
}: AgentOf<FlowDocument> & { readonly types: readonly StepKind[] }): AgentForm<FlowDocument> => ({
  name,
  about,
  read: source => file.text.read(source) as FlowDocument,
  write: (document, was) => file.text.write(document, was),
  describe,
  functions: withMeta(functionsOf(types), {
    add_step: {
      title: 'Add a step to a diagram of steps',
      effect: { does: 'adds' },
      examples: [{ name: 'Check the fields', type: nth(types, 0), after: 'Read the file' }],
    },
    set_step: {
      title: 'Change a step of a diagram of steps',
      effect: { does: 'changes' },
      examples: [{ step: 'Check the fields', retries: 3, timeout: '5 min' }],
    },
    remove_step: { title: 'Remove a step of a diagram of steps', effect: { does: 'removes' } },
    connect_steps: { title: 'Draw an arrow between two steps', effect: { does: 'adds' } },
    disconnect_steps: { title: 'Remove an arrow between two steps', effect: { does: 'removes' } },
  }),
});
