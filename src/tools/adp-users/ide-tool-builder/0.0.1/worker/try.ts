/* Tries a tool out as Plicea would use it, without a page: what a new item of it starts with, whether its file reads
   back as what was written, what its checks say of it, what the agent is told of it, and one function of the agent on a
   document where that is asked. */
import type { AgentForm } from '../../../../../core/platform/service/agent';
import type { DiskForm } from '../../../../../core/platform/disk';
import type { ToolShared } from '../../../../../core/platform/kind';
import type { ToolService } from '../../../../../core/platform/service/statement';
import type { ToolCode, Tried, TriedStep } from '../format/work';
import { same } from './asserts';
import type { TypeScript } from './compiler';
import { type Plicea, Tree } from './plicea';
import { fileFaults, fileOf, partOf } from './faults';
import { Running } from './run';

const MOST = 6000;
const cut = (text: string): string =>
  text.length > MOST ? `${text.slice(0, MOST)}\n(${text.length - MOST} more characters)` : text;
export interface TriedWith {
  /** the text of a file of the tool, instead of what a new one starts with */
  readonly text?: string;
  /** a function of the agent to call, by its name without that of the tool, and its arguments */
  readonly call?: string;
  readonly args?: object;
}

/** Tries the parts of a tool one after the other, and says of each what came of it. */
export async function tried(ts: TypeScript, known: Plicea, code: ToolCode, asked: TriedWith): Promise<Tried> {
  const tree = new Tree(known, code);
  const running = new Running(ts, tree);
  const steps: TriedStep[] = [];
  const at = (file: string): string => `${tree.folder}/${file}`;
  const step = async <V>(
    name: string,
    run: () => V | Promise<V>,
    words: (made: V) => string,
  ): Promise<V | undefined> => {
    try {
      const made = await run();
      steps.push({ step: name, fine: true, said: cut(words(made)) });
      return made;
    } catch (error) {
      steps.push({ step: name, fine: false, said: running.said(error) });
      return undefined;
    }
  };
  const part = (file: string, name: string): unknown => partOf(running, tree, file, name);

  const shared = await step(
    'What it says of itself (tool.ts)',
    () => part('tool.ts', 'tool') as ToolShared | undefined,
    made => (made?.kind ? `an item of it is a ${made.kind.label}` : 'it has no kind of its own'),
  );
  const starter = part('disk/starter.ts', 'newExampleFile') as ToolShared['newExampleFile'] | undefined;
  const form = part('disk/disk.ts', 'form') as DiskForm<unknown> | undefined;
  let { text } = asked;
  if (starter) {
    const example = await step(
      'What a new item starts with (disk/starter.ts)',
      () => starter('Tried'),
      made => (typeof made === 'string' ? made : JSON.stringify(made, null, 2)),
    );
    if (form && example !== undefined) {
      const { read, write } = fileOf(form, shared?.kind, code.doc.version);
      const written = await step(
        'The file it is written to (disk/disk.ts)',
        () => write(example),
        made => made,
      );
      if (written !== undefined) {
        text ??= written;
        await step(
          'The file reads back as what was written',
          () => {
            const document = read(written);
            if (!same(document, example)) {
              throw new Error(`It reads as ${JSON.stringify(document, null, 2)}.`);
            }
          },
          () => 'it does',
        );
      }
    } else if (typeof example === 'string') {
      text ??= example;
    }
  }
  const service = tree.has(at('service/service.ts'))
    ? await step(
        'Its service (service/service.ts)',
        () => part('service/service.ts', 'tool') as ToolService | undefined,
        made => `it has ${Object.keys(made ?? {}).join(', ') || 'nothing'}`,
      )
    : undefined;
  if (text === undefined) {
    return { steps };
  }
  const given = text;
  if (service?.checks) {
    await step(
      'What its checks find in the file',
      () =>
        fileFaults(
          running,
          tree,
          code.doc.version,
          `tried${typeof shared?.kind?.stored === 'string' ? shared.kind.stored : ''}`,
          given,
        ),
      found => found.join('\n') || 'nothing',
    );
  }
  const agent = service?.agent as AgentForm<unknown> | undefined;
  if (agent) {
    await triedAgent(agent, given, asked, step);
  }
  return { steps };
}

type Step = <V>(name: string, run: () => V | Promise<V>, words: (made: V) => string) => Promise<V | undefined>;

async function triedAgent(agent: AgentForm<unknown>, text: string, asked: TriedWith, step: Step): Promise<void> {
  const document = await step(
    'What the agent reads of it',
    () => agent.read(text),
    made => agent.describe(made),
  );
  await step(
    'The functions the agent has',
    () => agent.functions,
    all =>
      all
        .map(one => `${agent.name}_${one.name}: ${one.meta?.title ?? 'it has no meta, and Plicea refuses it'}`)
        .join('\n'),
  );
  if (!asked.call || document === undefined) {
    return;
  }
  const { call, args = {} } = asked;
  await step(
    `The function ${call}`,
    () => {
      const named = agent.functions.find(one => one.name === call || `${agent.name}_${one.name}` === call);
      if (!named) {
        throw new Error(`The tool offers no function ${call}.`);
      }
      const done = named.run(document, args as Readonly<Record<string, unknown>>);
      return done.document === undefined
        ? done.said
        : `${done.said}\nThe file is then:\n${agent.write(done.document, text)}`;
    },
    made => made,
  );
}
