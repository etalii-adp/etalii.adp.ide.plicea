/* What the agent is told of a workflow, and how it names a job and a step. */
import { type Edited, type StepMade, typedValue } from '../../format/edit';
import type { Job, Named, Step, Workflow } from '../../format/workflow';
import { counted, readWorkflow } from '../../format/read-workflow';
import { numberArg, textArg } from '../../../../../../../core/platform/service/agent-kit';
import type { PlainMap } from '../../format/splice';
import { setValue } from '../../format/jobs-and-steps';

export type Args = Readonly<Record<string, unknown>>;

/* the text an edit made; a refusal is thrown, in the words of the canvas */
export function done(edited: Edited): { text: string; element: string } {
  if (edited.refused !== undefined) {
    throw new Error(edited.refused);
  }
  return edited;
}

/* ---- what is given ----------------------------------------------------------------------------------------------- */

/* The job an argument of the agent names; where there is none, an error that lists the jobs there are. */
export function jobIn(text: string, args: Args, name = 'job'): Job {
  const workflow = readWorkflow(text);
  const id = textArg(args, name);
  const job = workflow.byId.get(id);
  if (!job) {
    throw new Error(
      `There is no job ${id}. The jobs are: ${workflow.jobs.map(one => one.id).join(', ') || 'none yet'}.`,
    );
  }
  return job;
}
/* a place from 1 as a place from 0 */
export function placeIn(args: Args, name: string): number | undefined {
  const value = numberArg(args, name, true);
  if (value !== undefined && value < 1) {
    throw new Error(`${name} is counted from 1.`);
  }
  return value === undefined ? undefined : value - 1;
}
/* The step an argument of the agent names. */
export function stepIn(job: Job, args: Args): Step {
  const at = placeIn(args, 'step');
  const step = at === undefined ? undefined : job.steps[at];
  if (!step) {
    throw new Error(`step is a place among the steps of ${job.id}, which has ${counted(job.steps.length, 'step')}.`);
  }
  return step;
}
/* a text that may be empty, to take what it sets away; undefined where it was not given */
export function given(args: Args, name: string): string | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`${name} is a text; "" takes it away.`);
  }
  return value;
}
/* a list of { name, value }; undefined where it was not given */
function valuesArg(args: Args, name: string): Array<readonly [string, string]> | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error(`${name} is a list of a name and a value each.`);
  }
  return value.map((one: unknown) => {
    const entry = one as { name?: unknown; value?: unknown } | null;
    if (typeof entry?.name !== 'string' || !/^[\w.-]+$/.test(entry.name) || typeof entry.value !== 'string') {
      throw new Error(`${name} holds entries of a name (letters, digits, - and _) and a value, both texts.`);
    }
    return [entry.name, entry.value] as const;
  });
}
const mapped = (values: ReadonlyArray<readonly [string, string]> | undefined): PlainMap | undefined =>
  values && Object.fromEntries(values.map(([name, value]) => [name, typedValue(value)]));

/* a step as it was given, for add_step and the steps of add_job */
export const stepMade = (args: Args): StepMade => ({
  name: textArg(args, 'name', true),
  id: textArg(args, 'step_id', true),
  if: textArg(args, 'if', true),
  uses: textArg(args, 'uses', true),
  run: textArg(args, 'run', true),
  with: mapped(valuesArg(args, 'with')),
  env: mapped(valuesArg(args, 'env')),
  shell: textArg(args, 'shell', true),
  directory: textArg(args, 'working_directory', true),
});

/* the text with the given values set, each emptied one taken away */
export function valued(text: string, element: string, what: 'with' | 'env', args: Args): string {
  let now = text;
  for (const [name, value] of valuesArg(args, what) ?? []) {
    now = done(setValue(now, element, what, name, value === '' ? undefined : value)).text;
  }
  return now;
}

/* ---- what is read ------------------------------------------------------------------------------------------------ */

const listed = (what: string, values: Named): string[] =>
  values.length ? [`${what}: ${values.map(([name, value]) => `${name}=${JSON.stringify(value)}`).join(', ')}`] : [];

function describeStep(step: Step): string {
  const does = step.uses
    ? `uses ${step.uses}`
    : step.run
      ? `runs ${JSON.stringify(step.run.trimEnd())}`
      : `has ${step.keys.join(', ') || 'nothing'}`;
  return [
    `  ${step.at + 1}. ${step.name ? `"${step.name}" ` : ''}${does}`,
    ...(step.id ? [`id ${step.id}`] : []),
    ...(step.if ? [`only if ${step.if}`] : []),
    ...(step.shell ? [`in ${step.shell}`] : []),
    ...(step.directory ? [`in the folder ${step.directory}`] : []),
    ...listed('with', step.with),
    ...listed('env', step.env),
  ].join('; ');
}
function describeJob(job: Job): string {
  return [
    [
      `Job ${job.id}${job.name ? ` "${job.name}"` : ''}`,
      job.uses ? `calls ${job.uses}` : `runs on ${job.runsOn || 'nothing yet'}`,
      job.needs.length ? `after ${job.needs.join(', ')}` : 'at the start',
      ...(job.if ? [`only if ${job.if}`] : []),
      ...(job.environment ? [`in the environment ${job.environment}`] : []),
      ...(job.timeout ? [`for ${job.timeout} minutes at most`] : []),
      ...(job.matrix
        ? [`over a matrix of ${job.matrix.over}${job.matrix.runs ? ` (${job.matrix.runs} runs)` : ''}`]
        : []),
      ...listed('with', job.with),
      ...listed('env', job.env),
    ].join('; '),
    ...job.steps.map(describeStep),
  ].join('\n');
}
/* A workflow in words. */
export function describe(text: string): string {
  const workflow: Workflow = readWorkflow(text);
  if (workflow.broken !== undefined) {
    return `The file cannot be read as a workflow. ${workflow.broken}`;
  }
  return [
    [
      `The workflow "${workflow.name || 'without a name'}" has ${counted(workflow.jobs.length, 'job')}.`,
      `It is started by: ${workflow.triggers.map(one => one.event + (one.detail ? ` (${one.detail})` : '')).join('; ') || 'nothing yet'}.`,
      ...(workflow.permissions ? [`Its permissions: ${workflow.permissions}.`] : []),
      ...(workflow.concurrency ? [`One at a time in the group ${workflow.concurrency}.`] : []),
      ...listed('Its env', workflow.env),
    ].join('\n'),
    ...workflow.jobs.map(describeJob),
    ...(workflow.findings.length
      ? [`Problems:\n${workflow.findings.map(one => `line ${one.line}: ${one.message}`).join('\n')}`]
      : []),
  ].join('\n\n');
}

/* ---- the functions ----------------------------------------------------------------------------------------------- */

export const JOB = { type: 'string', description: 'A job, by its id, the key it has under jobs.' } as const;
export const STEP = {
  type: 'integer',
  description: 'A step, by its place in its job, counted from 1.',
  minimum: 1,
} as const;
export const VALUES = (what: string) =>
  ({
    type: 'array',
    description: `${what} What is not named stays; an empty value takes one away.`,
    items: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'What it is called.' },
        value: { type: 'string', description: 'Its value, an expression as ${{ github.sha }} among them.' },
      },
      required: ['name', 'value'],
    },
  }) as const;
export const POSITION = {
  type: 'integer',
  description: 'Where among the steps it goes, counted from 1; after the last where not given.',
  minimum: 1,
} as const;
export const STEP_PARTS = {
  name: { type: 'string', description: 'What it is called in the log.' },
  uses: { type: 'string', description: 'The action it uses, with its version, as actions/checkout@v7.' },
  run: { type: 'string', description: 'The commands it runs, one a line. A step has uses or run, not both.' },
  with: VALUES('What the action is given.'),
  env: VALUES('Its environment variables.'),
  if: { type: 'string', description: "The condition it runs on, as failure() or github.ref == 'refs/heads/main'." },
  step_id: { type: 'string', description: 'An id other steps read its outputs by.' },
  shell: { type: 'string', description: 'The shell its commands run in, as bash or pwsh.' },
  working_directory: { type: 'string', description: 'The folder its commands run in.' },
} as const;
