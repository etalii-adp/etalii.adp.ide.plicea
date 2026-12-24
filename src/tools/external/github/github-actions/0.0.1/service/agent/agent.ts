/* What the GitHub Actions canvas offers the agent a person set (src/core/platform/service/agent.ts): the workflow in
   words, and the functions that change what starts it, its jobs and their steps, as a person does on the canvas. Each
   is an edit of the canvas's own (format/edit.ts), a splice of the text of the file, so that the comments and
   everything else in it stay as they were. A job is named by its id and a step by its place in its job, from 1. What a
   function is given is checked before anything changes, and a mistake is answered in words. Nothing here reads a
   disk. */
import type { AgentForm, AgentFunction } from '../../../../../../../core/platform/service/agent';
import {
  agentFunction,
  numberArg,
  textArg,
  textsArg,
  withMeta,
} from '../../../../../../../core/platform/service/agent-kit';
import { meta } from './meta';
import {
  addJob,
  addNeed,
  addStep,
  addTrigger,
  moveStep,
  removeJob,
  removeNeed,
  removeStep,
  removeTrigger,
  renameJob,
  setFilter,
  setJob,
  setStep,
  setValue,
  setWorkflow,
  typedValue,
  type Edited,
  type JobField,
  type StepField,
  type StepMade,
  type WorkflowField,
} from '../../format/edit';
import { EVENT_IDS, eventLabel, eventOf } from '../../format/events';
import type { PlainMap } from '../../format/splice';
import {
  counted,
  elementOf,
  jobElement,
  readWorkflow,
  stepElement,
  WORKFLOW,
  type Job,
  type Named,
  type Step,
  type Workflow,
} from '../../format/workflow';

type Args = Readonly<Record<string, unknown>>;

/* the text an edit made; a refusal is thrown, in the words of the canvas */
function done(edited: Edited): { text: string; element: string } {
  if (edited.refused !== undefined) {
    throw new Error(edited.refused);
  }
  return edited;
}

/* ---- what is given ----------------------------------------------------------------------------------------------- */

function jobIn(text: string, args: Args, name = 'job'): Job {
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
function placeIn(args: Args, name: string): number | undefined {
  const value = numberArg(args, name, true);
  if (value !== undefined && value < 1) {
    throw new Error(`${name} is counted from 1.`);
  }
  return value === undefined ? undefined : value - 1;
}
function stepIn(job: Job, args: Args): Step {
  const at = placeIn(args, 'step');
  const step = at === undefined ? undefined : job.steps[at];
  if (!step) {
    throw new Error(`step is a place among the steps of ${job.id}, which has ${counted(job.steps.length, 'step')}.`);
  }
  return step;
}
/* a text that may be empty, to take what it sets away; undefined where it was not given */
function given(args: Args, name: string): string | undefined {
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
const stepMade = (args: Args): StepMade => ({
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
function valued(text: string, element: string, what: 'with' | 'env', args: Args): string {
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
function describe(text: string): string {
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

const JOB = { type: 'string', description: 'A job, by its id, the key it has under jobs.' } as const;
const STEP = { type: 'integer', description: 'A step, by its place in its job, counted from 1.', minimum: 1 } as const;
const VALUES = (what: string) =>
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
const POSITION = {
  type: 'integer',
  description: 'Where among the steps it goes, counted from 1; after the last where not given.',
  minimum: 1,
} as const;
const STEP_PARTS = {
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
const JOB_PARTS = {
  name: { type: 'string', description: 'What it is called.' },
  runs_on: {
    type: 'string',
    description: 'The runner, as ubuntu-latest, windows-latest or macos-latest; several labels with commas between.',
  },
  needs: {
    type: 'array',
    description: 'The ids of the jobs it waits for, all of them; an empty list lets it start at once.',
    items: { type: 'string' },
  },
  if: { type: 'string', description: 'The condition it runs on.' },
} as const;

const functions: ReadonlyArray<AgentFunction<string>> = [
  agentFunction<string>(
    'change_workflow',
    'Changes what holds for the whole workflow. What is not given stays as it is; "" takes it away.',
    {
      name: { type: 'string', description: 'What it is called.' },
      run_name: { type: 'string', description: 'What each run of it is called, an expression among it.' },
      permissions: {
        type: 'string',
        description: 'What its token may do: read-all, write-all, none, or scopes as contents: read, packages: write.',
      },
      concurrency: { type: 'string', description: 'The group of which one run goes at a time.' },
      env: VALUES('Environment variables of every job.'),
    },
    [],
    (before, args) => {
      let text = before;
      const fields: Array<[string, WorkflowField]> = [
        ['name', 'name'],
        ['run_name', 'run-name'],
        ['permissions', 'permissions'],
        ['concurrency', 'concurrency'],
      ];
      for (const [name, field] of fields) {
        const value = given(args, name);
        if (value !== undefined) {
          text = done(setWorkflow(text, field, value)).text;
        }
      }
      text = valued(text, WORKFLOW, 'env', args);
      return changed(before, text, 'the workflow', 'Change workflow');
    },
  ),
  agentFunction<string>(
    'set_trigger',
    'Lets an event of GitHub start the workflow, where it does not yet, and sets its filters. A filter that is not named stays; one with no values is taken away.',
    {
      event: { type: 'string', description: 'The event, as GitHub names it.', enum: EVENT_IDS },
      filters: {
        type: 'array',
        description:
          'Its filters: branches, tags, paths and their -ignore for push; types too for pull_request; cron for schedule, a list of times of five parts, in UTC.',
        items: {
          type: 'object',
          properties: {
            filter: { type: 'string', description: 'The filter, as branches, types or cron.' },
            values: { type: 'array', description: 'What it lets through.', items: { type: 'string' } },
          },
          required: ['filter', 'values'],
        },
      },
    },
    ['event'],
    (before, args) => {
      const event = textArg(args, 'event');
      if (!eventOf(event)) {
        throw new Error(`event is one of ${EVENT_IDS.join(', ')}.`);
      }
      let text = before;
      if (!readWorkflow(before).triggers.some(one => one.event === event)) {
        text = done(addTrigger(before, event)).text;
      }
      const filters = args.filters ?? [];
      if (!Array.isArray(filters)) {
        throw new Error('filters is a list of a filter and its values each.');
      }
      for (const one of filters as Args[]) {
        text = done(setFilter(text, event, textArg(one, 'filter'), textsArg(one, 'values'))).text;
      }
      return changed(before, text, `what starts it: ${eventLabel(event)}`, `Set ${eventLabel(event)}`);
    },
  ),
  agentFunction<string>(
    'remove_trigger',
    'Stops an event from starting the workflow, and takes its filters away.',
    { event: { type: 'string', description: 'The event, as GitHub names it.' } },
    ['event'],
    (before, args) => {
      const event = textArg(args, 'event');
      return {
        document: done(removeTrigger(before, event)).text,
        said: `${eventLabel(event)} does not start it any more.`,
        label: `Remove ${eventLabel(event)}`,
      };
    },
  ),
  agentFunction<string>(
    'add_job',
    'Adds a job after the last one, with its steps in their order, or with uses a job that calls another workflow and has no steps.',
    {
      id: { type: 'string', description: 'Its id: letters, digits, - and _, starting with a letter or _.' },
      ...JOB_PARTS,
      uses: {
        type: 'string',
        description: 'The workflow it calls, as ./.github/workflows/build.yml; it has no steps then.',
      },
      steps: {
        type: 'array',
        description: 'Its steps, in the order they run.',
        items: { type: 'object', properties: STEP_PARTS, required: [] },
      },
    },
    ['id'],
    (before, args) => {
      const id = textArg(args, 'id');
      const uses = textArg(args, 'uses', true);
      const steps = args.steps ?? [];
      if (!Array.isArray(steps)) {
        throw new Error('steps is a list of steps.');
      }
      if (uses && steps.length) {
        throw new Error('A job that calls a workflow has no steps of its own.');
      }
      let text = done(
        addJob(before, {
          id,
          name: textArg(args, 'name', true),
          runsOn: textArg(args, 'runs_on', true) || undefined,
          needs: textsArg(args, 'needs'),
          if: textArg(args, 'if', true),
          uses,
        }),
      ).text;
      for (const step of steps as Args[]) {
        text = done(addStep(text, id, stepMade(step))).text;
      }
      return {
        document: text,
        said: `Added the job ${id}${uses ? `, which calls ${uses}` : ` with ${counted(steps.length, 'step')}`}.`,
        label: `Add job ${id}`,
      };
    },
  ),
  agentFunction<string>(
    'change_job',
    'Changes a job. What is not given stays as it is; "" takes it away. With another id, every job that waits for it and every expression that reads it follows.',
    {
      job: JOB,
      id: { type: 'string', description: 'The id it gets.' },
      ...JOB_PARTS,
      environment: { type: 'string', description: 'The environment it deploys to.' },
      timeout_minutes: { type: 'integer', description: 'How long it may take. 0 takes the limit away.', minimum: 0 },
      uses: { type: 'string', description: 'Of a job that calls a workflow: the one it calls.' },
      with: VALUES('Of a job that calls a workflow: what that is given.'),
      env: VALUES('Its environment variables.'),
    },
    ['job'],
    (before, args) => {
      const job = jobIn(before, args);
      let text = before;
      const fields: Array<[string, JobField]> = [
        ['name', 'name'],
        ['runs_on', 'runs-on'],
        ['if', 'if'],
        ['environment', 'environment'],
        ['uses', 'uses'],
      ];
      for (const [name, field] of fields) {
        const value = given(args, name);
        if (value !== undefined) {
          text = done(setJob(text, job.id, field, value)).text;
        }
      }
      const timeout = numberArg(args, 'timeout_minutes', true);
      if (timeout !== undefined) {
        text = done(setJob(text, job.id, 'timeout-minutes', timeout > 0 ? String(timeout) : '')).text;
      }
      if (args.needs !== undefined) {
        const needs = textsArg(args, 'needs');
        for (const need of job.needs.filter(one => !needs.includes(one))) {
          text = done(removeNeed(text, job.id, need)).text;
        }
        for (const need of needs.filter(one => !job.needs.includes(one))) {
          text = done(addNeed(text, job.id, need)).text;
        }
      }
      text = valued(text, jobElement(job.id), 'with', args);
      text = valued(text, jobElement(job.id), 'env', args);
      const id = textArg(args, 'id', true);
      if (id) {
        text = done(renameJob(text, job.id, id)).text;
      }
      return changed(before, text, `the job ${id || job.id}`, `Change job ${job.id}`);
    },
  ),
  agentFunction<string>(
    'remove_job',
    'Takes a job away with its steps. The jobs that waited for it wait for it no longer.',
    { job: JOB },
    ['job'],
    (before, args) => {
      const job = jobIn(before, args);
      return {
        document: done(removeJob(before, job.id)).text,
        said: `${job.id} is gone, with ${counted(job.steps.length, 'step')}.`,
        label: `Delete job ${job.id}`,
      };
    },
  ),
  agentFunction<string>(
    'add_step',
    'Adds a step to a job: one that uses an action, or one that runs commands.',
    { job: JOB, position: POSITION, ...STEP_PARTS },
    ['job'],
    (before, args) => {
      const job = jobIn(before, args);
      const made = done(addStep(before, job.id, stepMade(args), placeIn(args, 'position')));
      const on = elementOf(made.element);
      return {
        document: made.text,
        said: `Added step ${on?.what === 'step' ? on.at + 1 : ''} of ${job.id}.`,
        label: `Add step to ${job.id}`,
      };
    },
  ),
  agentFunction<string>(
    'change_step',
    'Changes a step. What is not given stays as it is; "" takes it away.',
    { job: JOB, step: STEP, ...STEP_PARTS },
    ['job', 'step'],
    (before, args) => {
      const step = stepIn(jobIn(before, args), args);
      let text = before;
      const fields: Array<[string, StepField]> = [
        ['name', 'name'],
        ['uses', 'uses'],
        ['run', 'run'],
        ['if', 'if'],
        ['step_id', 'id'],
        ['shell', 'shell'],
        ['working_directory', 'working-directory'],
      ];
      for (const [name, field] of fields) {
        const value = given(args, name);
        if (value !== undefined) {
          text = done(setStep(text, step.job, step.at, field, value)).text;
        }
      }
      text = valued(text, stepElement(step.job, step.at), 'with', args);
      text = valued(text, stepElement(step.job, step.at), 'env', args);
      return changed(before, text, `step ${step.at + 1} of ${step.job}`, `Change step of ${step.job}`);
    },
  ),
  agentFunction<string>(
    'move_step',
    'Moves a step, with the comments above it, to another place in its job or into another job.',
    {
      job: JOB,
      step: STEP,
      to_job: { ...JOB, description: 'The job it goes to, by its id; its own where not given.' },
      position: {
        ...POSITION,
        description: 'The place it has afterwards among the steps there, counted from 1; the last where not given.',
      },
    },
    ['job', 'step'],
    (before, args) => {
      const step = stepIn(jobIn(before, args), args);
      const to = textArg(args, 'to_job', true) ? jobIn(before, args, 'to_job') : jobIn(before, args);
      const wanted = placeIn(args, 'position') ?? to.steps.length;
      /* the canvas counts the places as they are before the move */
      const place = to.id === step.job && wanted > step.at ? wanted + 1 : wanted;
      const made = done(moveStep(before, step.job, step.at, to.id, place));
      const on = elementOf(made.element);
      return {
        document: made.text,
        said: `It is step ${on?.what === 'step' ? on.at + 1 : ''} of ${to.id} now.`,
        label: `Move step of ${step.job}`,
      };
    },
  ),
  agentFunction<string>(
    'remove_step',
    'Takes a step away. The steps after it get the place before theirs.',
    { job: JOB, step: STEP },
    ['job', 'step'],
    (before, args) => {
      const step = stepIn(jobIn(before, args), args);
      return {
        document: done(removeStep(before, step.job, step.at)).text,
        said: `"${step.title}" is gone from ${step.job}.`,
        label: `Delete step of ${step.job}`,
      };
    },
  ),
];

/* what a change answers; one that changed nothing says so, so that the agent does not think it did */
function changed(before: string, text: string, what: string, label: string) {
  if (text === before) {
    throw new Error('Nothing was changed: say what to change, other than it is.');
  }
  return { document: text, said: `Changed ${what}.`, label };
}

export const agent: AgentForm<string> = {
  name: 'github_actions',
  about:
    'A GitHub Actions workflow is GitHub’s own .yml file of .github/workflows, shown on a canvas: the events that start it, its jobs, and the steps of each job. Jobs run at the same time unless one waits for another (needs). A job is named by its id, the key it has under jobs, and a step by its place in its job, counted from 1, which changes when steps before it are added, moved or taken away. Each function changes only its own lines, so comments and formatting stay. Pin every action to a version (actions/checkout@v7), keep secrets in ${{ secrets.NAME }} and never in the file, and give the workflow no more permissions than it needs. The Problems the workflow reads with say what GitHub would refuse.',
  read: text => text,
  write: text => text,
  describe,
  functions: withMeta(functions, meta),
};
