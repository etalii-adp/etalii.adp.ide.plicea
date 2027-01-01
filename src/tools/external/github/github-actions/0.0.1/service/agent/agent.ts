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
import {
  type Args,
  JOB,
  POSITION,
  STEP,
  STEP_PARTS,
  VALUES,
  describe,
  done,
  given,
  jobIn,
  placeIn,
  stepIn,
  stepMade,
  valued,
} from './describe';
import { type WorkflowField, addJob, addTrigger, removeTrigger, setFilter, setWorkflow } from '../../format/edit';
import { WORKFLOW, elementOf, jobElement, stepElement } from '../../format/workflow';
import { EVENT_IDS, eventLabel, eventOf } from '../../format/events';
import { counted, readWorkflow } from '../../format/read-workflow';
import {
  type JobField,
  type StepField,
  addNeed,
  addStep,
  moveStep,
  removeJob,
  removeNeed,
  removeStep,
  renameJob,
  setJob,
  setStep,
} from '../../format/jobs-and-steps';
import { meta } from './meta';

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
      job: { type: 'string', description: 'Its id: letters, digits, - and _, starting with a letter or _.' },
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
    ['job'],
    (before, args) => {
      const id = textArg(args, 'job');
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
  unread: doc => readWorkflow(doc).broken,
  describe,
  functions: withMeta(functions, meta),
};
