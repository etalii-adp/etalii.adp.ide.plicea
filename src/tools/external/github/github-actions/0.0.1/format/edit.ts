/* What changes a workflow: one function a gesture of its canvas, of its Properties and of the agent, each a splice of
   the text of the file (splice.ts), so that every comment and everything else in it stays as it was written. A change
   that cannot be made answers why, in words, and changes nothing. */
import type { Job, Step } from './workflow';
import { type Path, type Plain, type PlainMap, Refused, isPlainMap, parsed } from './splice';
import { WORKFLOW, type Workflow, jobElement, triggerElement } from './workflow';
import { readWorkflow } from './read-workflow';
import { removeAt, setAt, setList } from './set-at';
import { COMMON, eventLabel, eventOf } from './events';
import { JOB_ID, isCron } from './check-job';
import { nth } from '../../../../../../core/platform/present';

/** The text after a change with the element it is about, or why the change was refused. */
export type Edited = { text: string; element: string; refused?: undefined } | { refused: string };

/* a change, with a refusal answered in its words */
export function made(change: () => { text: string; element: string }): Edited {
  try {
    return change();
  } catch (error) {
    if (error instanceof Refused) {
      return { refused: error.message };
    }
    throw error;
  }
}

/* the workflow of a text that can be changed at all */
export function readable(text: string): Workflow {
  const workflow = readWorkflow(text);
  if (workflow.broken !== undefined) {
    throw new Refused(`The file cannot be read, so it is changed as text first. ${workflow.broken}`);
  }
  return workflow;
}
/* The job with an id, or why there is none. */
export function jobOf(workflow: Workflow, id: string): Job {
  const job = workflow.byId.get(id);
  if (!job) {
    throw new Refused(`There is no job ${id}.`);
  }
  return job;
}
/* The step at a place in a job, or why there is none. */
export function stepOf(workflow: Workflow, id: string, at: number): Step {
  const step = jobOf(workflow, id).steps[at];
  if (!step) {
    throw new Refused(`${id} has no step ${at + 1}.`);
  }
  return step;
}

/* What a person typed for a value, as YAML has it: true and false as they are, and everything else as the text it is,
   so that 3.10 stays a version and does not become 3.1. */
export const typedValue = (value: string): Plain =>
  value === 'true' ? true : value === 'false' ? false : value.replace(/\r\n/g, '\n');
/* a number where one is meant, and otherwise the text, as an expression is one */
export const countOf = (value: string): Plain => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : value.trim());

/* sets a value, or takes it away where it is empty */
export const put = (text: string, path: Path, value: Plain): string =>
  value === '' || value === null ? removeAt(text, path) : setAt(text, path, value);

/* ---- the workflow ------------------------------------------------------------------------------------------------ */

export type WorkflowField = 'name' | 'run-name' | 'permissions' | 'concurrency';
export const setWorkflow = (text: string, field: WorkflowField, value: string): Edited =>
  made(() => {
    readable(text);
    const said = value.trim();
    if (field === 'concurrency' && said && isPlainMap(((parsed(text).toJS() ?? {}) as PlainMap).concurrency)) {
      return { text: setAt(text, [field, 'group'], said), element: WORKFLOW };
    }
    return { text: put(text, [field], field === 'permissions' ? permissionsTyped(said) : said), element: WORKFLOW };
  });

/* read-all, write-all, none, or scopes as contents: read, packages: write */
export function permissionsTyped(value: string): Plain {
  const said = value.trim();
  if (!said || said === 'read-all' || said === 'write-all') {
    return said;
  }
  if (said === 'none' || said === '{}') {
    return {};
  }
  const scopes: PlainMap = {};
  for (const one of said.split(/[,\n]/)) {
    const match = /^\s*([a-z-]+)\s*:\s*(read|write|none)\s*$/.exec(one);
    if (!match) {
      throw new Refused(
        `"${one.trim()}" is no permission: write read-all, write-all, none, or scopes as contents: read, packages: write.`,
      );
    }
    scopes[nth(match, 1)] = nth(match, 2);
  }
  return scopes;
}

/* ---- what starts it ---------------------------------------------------------------------------------------------- */

/* what an event starts with when it is added: what it cannot do without */
const starting = (event: string): Plain =>
  event === 'schedule'
    ? [{ cron: '0 6 * * 1' }]
    : event === 'workflow_run'
      ? { workflows: ['Build'], types: ['completed'] }
      : null;

export const addTrigger = (text: string, event: string, value: Plain = starting(event)): Edited =>
  made(() => {
    const workflow = readable(text);
    if (!eventOf(event)) {
      throw new Refused(`GitHub has no event ${event}. The usual ones are ${COMMON.map(one => one.id).join(', ')}.`);
    }
    if (workflow.triggers.some(one => one.event === event)) {
      throw new Refused(`${eventLabel(event)} starts this workflow already.`);
    }
    return { text: setAt(eventsAsMap(text), ['on', event], value), element: triggerElement(event) };
  });

/* on: push and on: [push, pull_request] written as a mapping, which alone holds the filters of an event */
function eventsAsMap(text: string): string {
  const on = (parsed(text).toJS() as PlainMap | null)?.on;
  if (on === undefined || on === null || isPlainMap(on)) {
    return text;
  }
  const events = Array.isArray(on) ? on.map(String) : [String(on)];
  return setAt(text, ['on'], Object.fromEntries(events.map(event => [event, null])));
}

export const removeTrigger = (text: string, event: string): Edited =>
  made(() => {
    const workflow = readable(text);
    if (!workflow.triggers.some(one => one.event === event)) {
      throw new Refused(`${eventLabel(event)} does not start this workflow.`);
    }
    const on = (parsed(text).toJS() as PlainMap).on;
    const path = Array.isArray(on) ? ['on', on.map(String).indexOf(event)] : isPlainMap(on) ? ['on', event] : ['on'];
    return { text: removeAt(text, path), element: WORKFLOW };
  });

/* a filter of an event, as the branches of a push: the list of what it lets through, none to take it away */
export const setFilter = (text: string, event: string, filter: string, values: readonly string[]): Edited =>
  made(() => {
    const workflow = readable(text);
    const trigger = workflow.triggers.find(one => one.event === event);
    if (!trigger) {
      throw new Refused(`${eventLabel(event)} does not start this workflow.`);
    }
    const said = values.map(value => value.trim()).filter(Boolean);
    const element = triggerElement(event);
    if (!eventOf(event)?.filters.includes(filter)) {
      throw new Refused(`${eventLabel(event)} takes no ${filter}.`);
    }
    if (filter === 'cron') {
      const wrong = said.find(cron => !isCron(cron));
      if (wrong !== undefined || !said.length) {
        throw new Refused(
          wrong === undefined
            ? 'A schedule needs a time. Remove the schedule itself to stop it.'
            : `"${wrong}" is no time GitHub reads: it has five parts, minute, hour, day, month and weekday, as 0 6 * * 1.`,
        );
      }
      return { text: setSchedule(text, said), element };
    }
    if (['inputs', 'secrets', 'outputs'].includes(filter)) {
      throw new Refused(`The ${filter} of a workflow each have settings of their own. Change them as text.`);
    }
    const as = eventsAsMap(text);
    if (said.length) {
      return { text: setList(as, ['on', event, filter], said), element };
    }
    if (!trigger.filters.has(filter)) {
      return { text, element };
    }
    /* the event stays, with nothing under it, where that was its last filter */
    return {
      text: trigger.filters.size === 1 ? setAt(as, ['on', event], null) : removeAt(as, ['on', event, filter]),
      element,
    };
  });
/* the times of a schedule, each entry that stays as it is with its time zone */
function setSchedule(text: string, crons: readonly string[]): string {
  const on = (parsed(text).toJS() as PlainMap).on;
  const before = isPlainMap(on) && Array.isArray(on.schedule) ? on.schedule.filter(isPlainMap) : [];
  return setAt(
    text,
    ['on', 'schedule'],
    crons.map((cron, at) => {
      const kept = before.find(one => one.cron === cron) ?? before[at];
      return { ...kept, cron };
    }),
  );
}

/* ---- jobs -------------------------------------------------------------------------------------------------------- */

/** What a new job is made of. */
export interface JobMade {
  id?: string;
  name?: string;
  runsOn?: string | undefined;
  needs?: readonly string[];
  if?: string;
  uses?: string;
  steps?: readonly StepMade[];
  strategy?: PlainMap;
}
export interface StepMade {
  name?: string;
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  with?: PlainMap | undefined;
  env?: PlainMap | undefined;
  shell?: string;
  directory?: string;
}
const filled = (entries: ReadonlyArray<readonly [string, Plain | undefined]>): PlainMap =>
  Object.fromEntries(
    entries.flatMap(([key, value]) =>
      value === undefined || value === '' || (isPlainMap(value) && !Object.keys(value).length)
        ? []
        : [[key, value] as [string, Plain]],
    ),
  );
export const stepData = (step: StepMade): PlainMap =>
  filled([
    ['name', step.name],
    ['id', step.id],
    ['if', step.if],
    ['uses', step.uses],
    ['with', step.with],
    ['shell', step.shell],
    ['working-directory', step.directory],
    ['env', step.env],
    ['run', step.run],
  ]);

/** An id for a job made from what it is called, which no other job has. */
export function newJobId(workflow: Workflow, name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '-')
      .replace(/^[-\d]+/, '')
      .replace(/-$/, '') || 'job';
  let id = base;
  for (let n = 2; workflow.byId.has(id); n++) {
    id = `${base}-${n}`;
  }
  return id;
}

export const addJob = (text: string, job: JobMade): Edited =>
  made(() => {
    const workflow = readable(text);
    const id = job.id ?? newJobId(workflow, job.name ?? 'job');
    freeId(workflow, id);
    for (const need of job.needs ?? []) {
      jobOf(workflow, need);
    }
    const needs = job.needs?.length === 1 ? job.needs[0] : job.needs?.length ? [...job.needs] : undefined;
    const data = filled([
      ['name', job.name],
      ['if', job.if],
      ['needs', needs],
      ['runs-on', job.uses ? undefined : (job.runsOn ?? 'ubuntu-latest')],
      ['strategy', job.strategy],
      ['uses', job.uses],
      ['steps', job.uses ? undefined : (job.steps ?? []).map(stepData)],
    ]);
    return { text: setAt(text, ['jobs', id], data), element: jobElement(id) };
  });
/* An id no job of the workflow has yet. */
export function freeId(workflow: Workflow, id: string): void {
  if (!JOB_ID.test(id)) {
    throw new Refused(
      `"${id}" cannot be the id of a job: it starts with a letter or _ and holds letters, digits, - and _.`,
    );
  }
  if (workflow.byId.has(id)) {
    throw new Refused(`There is a job ${id} already.`);
  }
}
