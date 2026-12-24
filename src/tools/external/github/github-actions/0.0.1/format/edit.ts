/* What changes a workflow: one function a gesture of its canvas, of its Properties and of the agent, each a splice of
   the text of the file (splice.ts), so that every comment and everything else in it stays as it was written. A change
   that cannot be made answers why, in words, and changes nothing. */
import { isSeq } from 'yaml';
import { COMMON, eventLabel, eventOf } from './events';
import {
  insertAt,
  isPlainMap,
  moveEntry,
  nodeAt,
  parsed,
  Refused,
  removeAt,
  renameKey,
  setAt,
  setList,
  type Path,
  type Plain,
  type PlainMap,
} from './splice';
import {
  elementOf,
  isCron,
  JOB_ID,
  jobElement,
  LINKS_LINE,
  readWorkflow,
  stepElement,
  triggerElement,
  waitsFor,
  WORKFLOW,
  type Workflow,
} from './workflow';

/** The text after a change with the element it is about, or why the change was refused. */
export type Edited = { text: string; element: string; refused?: undefined } | { refused: string };

/* a change, with a refusal answered in its words */
function made(change: () => { text: string; element: string }): Edited {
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
function readable(text: string): Workflow {
  const workflow = readWorkflow(text);
  if (workflow.broken !== undefined) {
    throw new Refused(`The file cannot be read, so it is changed as text first. ${workflow.broken}`);
  }
  return workflow;
}
function jobOf(workflow: Workflow, id: string) {
  const job = workflow.byId.get(id);
  if (!job) {
    throw new Refused(`There is no job ${id}.`);
  }
  return job;
}
function stepOf(workflow: Workflow, id: string, at: number) {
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
const countOf = (value: string): Plain => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : value.trim());

/* sets a value, or takes it away where it is empty */
const put = (text: string, path: Path, value: Plain): string =>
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
    scopes[match[1]] = match[2];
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
  runsOn?: string;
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
  with?: PlainMap;
  env?: PlainMap;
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
const stepData = (step: StepMade): PlainMap =>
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
function freeId(workflow: Workflow, id: string): void {
  if (!JOB_ID.test(id)) {
    throw new Refused(
      `"${id}" cannot be the id of a job: it starts with a letter or _ and holds letters, digits, - and _.`,
    );
  }
  if (workflow.byId.has(id)) {
    throw new Refused(`There is a job ${id} already.`);
  }
}

export type JobField = 'name' | 'runs-on' | 'if' | 'environment' | 'timeout-minutes' | 'uses';
export const setJob = (text: string, id: string, field: JobField, value: string): Edited =>
  made(() => {
    const workflow = readable(text);
    const job = jobOf(workflow, id);
    const said = value.trim();
    const element = jobElement(id);
    if (field === 'runs-on') {
      if (!said) {
        throw new Refused('A job needs a runner to run on, as ubuntu-latest.');
      }
      const labels = said.includes('${{')
        ? [said]
        : said
            .split(',')
            .map(one => one.trim())
            .filter(Boolean);
      return { text: setAt(text, ['jobs', id, field], labels.length === 1 ? labels[0] : labels), element };
    }
    if (field === 'uses' && !said) {
      throw new Refused('This job calls a workflow, so it needs one to call.');
    }
    if (field === 'uses' && !job.uses) {
      throw new Refused(`${id} has steps of its own, so it calls no workflow.`);
    }
    if (field === 'environment' && said && isPlainMap(environmentOf(text, id))) {
      return { text: setAt(text, ['jobs', id, field, 'name'], said), element };
    }
    return { text: put(text, ['jobs', id, field], field === 'timeout-minutes' ? countOf(said) : said), element };
  });
const environmentOf = (text: string, id: string): Plain | undefined =>
  ((parsed(text).toJS() as { jobs: Record<string, PlainMap> }).jobs[id] ?? {}).environment;

/* another id for a job: every job that needs it and every expression that reads it follows, and so does its link */
export const renameJob = (text: string, id: string, to: string): Edited =>
  made(() => {
    const workflow = readable(text);
    jobOf(workflow, id);
    const name = to.trim();
    if (name === id) {
      return { text, element: jobElement(id) };
    }
    freeId(workflow, name);
    let now = renameKey(text, ['jobs', id], name);
    for (const job of workflow.jobs) {
      if (job.needs.includes(id)) {
        const path = ['jobs', job.id === id ? name : job.id, 'needs'];
        now = isSeq(nodeAt(parsed(now), path))
          ? setAt(now, [...path, job.needs.indexOf(id)], name)
          : setAt(now, path, name);
      }
    }
    const read = new RegExp(`\\b(needs|jobs)\\.${id}(?![\\w-])`, 'g');
    now = now
      .split('\n')
      .map(line => (/^\s*#/.test(line) ? line : line.replace(read, `$1.${name}`)))
      .join('\n');
    const links = new Map([...workflow.links].map(([job, link]) => [job === id ? name : job, link]));
    return { text: withLinks(now, links), element: jobElement(name) };
  });

export const removeJob = (text: string, id: string): Edited =>
  made(() => {
    const workflow = readable(text);
    jobOf(workflow, id);
    let now = text;
    for (const job of workflow.jobs) {
      if (job.id !== id && job.needs.includes(id)) {
        now = withNeeds(
          now,
          job.id,
          job.needs.filter(need => need !== id),
        );
      }
    }
    now = removeAt(now, ['jobs', id]);
    return { text: withLinks(now, new Map([...workflow.links].filter(([job]) => job !== id))), element: '' };
  });

/* the jobs a job waits for, with the entries that stay left as they are written */
function withNeeds(text: string, id: string, needs: readonly string[]): string {
  const path = ['jobs', id, 'needs'];
  const list = nodeAt(parsed(text), path);
  if (needs.length && isSeq(list) && !list.flow) {
    return setList(text, path, needs);
  }
  return needs.length ? setAt(text, path, needs.length === 1 ? needs[0] : [...needs]) : removeAt(text, path);
}

/** Why a job cannot wait for another, or nothing where it can. */
export function whyNotNeed(workflow: Workflow, id: string, need: string): string | undefined {
  if (id === need) {
    return 'A job cannot wait for itself.';
  }
  if (workflow.byId.get(id)?.needs.includes(need)) {
    return `${id} waits for ${need} already.`;
  }
  return waitsFor(workflow, need, id)
    ? `${need} waits for ${id}, so ${id} cannot wait for ${need}: neither would ever start.`
    : undefined;
}
export const addNeed = (text: string, id: string, need: string): Edited =>
  made(() => {
    const workflow = readable(text);
    const job = jobOf(workflow, id);
    jobOf(workflow, need);
    const why = whyNotNeed(workflow, id, need);
    if (why) {
      throw new Refused(why);
    }
    return { text: withNeeds(text, id, [...job.needs, need]), element: jobElement(id) };
  });
export const removeNeed = (text: string, id: string, need: string): Edited =>
  made(() => {
    const job = jobOf(readable(text), id);
    if (!job.needs.includes(need)) {
      throw new Refused(`${id} does not wait for ${need}.`);
    }
    return {
      text: withNeeds(
        text,
        id,
        job.needs.filter(one => one !== need),
      ),
      element: jobElement(id),
    };
  });

/* ---- steps ------------------------------------------------------------------------------------------------------- */

export const addStep = (text: string, id: string, step: StepMade, at?: number): Edited =>
  made(() => {
    const job = jobOf(readable(text), id);
    if (job.uses) {
      throw new Refused(`${id} calls a workflow, which has the steps; it has none of its own.`);
    }
    if (!step.uses && !step.run) {
      throw new Refused('A step needs run, for commands, or uses, for an action.');
    }
    if (step.uses && step.run) {
      throw new Refused('A step runs commands or uses an action, not both.');
    }
    const place = Math.max(0, Math.min(at ?? job.steps.length, job.steps.length));
    return {
      text: insertAt(text, ['jobs', id, 'steps'], place, stepData(step)),
      element: stepElement(id, place),
    };
  });

export type StepField = 'name' | 'id' | 'if' | 'uses' | 'run' | 'shell' | 'working-directory';
export const setStep = (text: string, id: string, at: number, field: StepField, value: string): Edited =>
  made(() => {
    const step = stepOf(readable(text), id, at);
    const said = field === 'run' ? value.replace(/\r\n/g, '\n').trimEnd() : value.trim();
    const path = ['jobs', id, 'steps', at, field];
    if (!said && ((field === 'run' && step.run) || (field === 'uses' && step.uses))) {
      throw new Refused('A step has to do something. Delete the step instead.');
    }
    if (field === 'run' && step.uses) {
      throw new Refused('This step uses an action, so it runs no commands.');
    }
    if (field === 'uses' && step.run) {
      throw new Refused('This step runs commands, so it uses no action.');
    }
    /* commands of several lines end in a line break, as a literal block without a sign after it has them */
    const lines = field === 'run' && said.includes('\n') ? said + '\n' : said;
    return { text: put(text, path, lines), element: stepElement(id, at) };
  });

/* where the values of an element are: what an action or a workflow is given, or the environment */
function valuesPath(element: string, what: 'with' | 'env'): Path {
  const on = elementOf(element);
  if (on?.what === 'workflow' && what === 'env') {
    return [what];
  }
  if (on?.what === 'job') {
    return ['jobs', on.id, what];
  }
  if (on?.what === 'step') {
    return ['jobs', on.job, 'steps', on.at, what];
  }
  throw new Refused(`It takes no ${what}.`);
}
/* a value given to an action or put in the environment, by its name; undefined takes it away */
export const setValue = (
  text: string,
  element: string,
  what: 'with' | 'env',
  name: string,
  value: string | undefined,
): Edited =>
  made(() => {
    readable(text);
    if (!/^[\w.-]+$/.test(name)) {
      throw new Refused(`"${name}" cannot be a name: it holds letters, digits, - and _.`);
    }
    const path = [...valuesPath(element, what), name];
    return { text: value === undefined ? removeAt(text, path) : setAt(text, path, typedValue(value)), element };
  });

export const removeStep = (text: string, id: string, at: number): Edited =>
  made(() => {
    stepOf(readable(text), id, at);
    return { text: removeAt(text, ['jobs', id, 'steps', at]), element: jobElement(id) };
  });

/* a step moved to a place among the steps of a job, the place counted as the steps are before it moves */
export const moveStep = (text: string, id: string, at: number, to: string, place: number): Edited =>
  made(() => {
    const workflow = readable(text);
    stepOf(workflow, id, at);
    const target = jobOf(workflow, to);
    if (target.uses) {
      throw new Refused(`${to} calls a workflow, which has the steps; it has none of its own.`);
    }
    const wanted = Math.max(0, Math.min(place, target.steps.length));
    const landed = id === to && wanted > at ? wanted - 1 : wanted;
    if (id === to && landed === at) {
      return { text, element: stepElement(id, at) };
    }
    return {
      text: moveEntry(text, ['jobs', id, 'steps'], at, ['jobs', to, 'steps'], landed),
      element: stepElement(to, landed),
    };
  });

/** The text without what several elements stand for: steps from the last to the first, so that the places of the others
    hold, then jobs and what starts the workflow. What cannot be taken away says why. */
export function removeAll(text: string, elements: readonly string[]): Edited {
  const parts = elements.flatMap(one => elementOf(one) ?? []);
  const jobs = new Set(parts.flatMap(one => (one.what === 'job' ? [one.id] : [])));
  const steps = parts
    .flatMap(one => (one.what === 'step' && !jobs.has(one.job) ? [one] : []))
    .sort((one, other) => other.at - one.at);
  const changes: Array<(now: string) => Edited> = [
    ...parts.flatMap(one =>
      one.what === 'need' && !jobs.has(one.job) && !jobs.has(one.need)
        ? [(now: string) => removeNeed(now, one.job, one.need)]
        : [],
    ),
    ...steps.map(one => (now: string) => removeStep(now, one.job, one.at)),
    ...[...jobs].map(id => (now: string) => removeJob(now, id)),
    ...parts.flatMap(one => (one.what === 'trigger' ? [(now: string) => removeTrigger(now, one.event)] : [])),
  ];
  let now = text;
  for (const change of changes) {
    const next = change(now);
    if (next.refused !== undefined) {
      return next;
    }
    now = next.text;
  }
  return { text: now, element: '' };
}

/* ---- the line of links --------------------------------------------------------------------------------------------- */

/** The text with its line of links saying which id each job shares; none where no job is linked. */
export function withLinks(text: string, links: ReadonlyMap<string, string>): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const said = links.size
    ? `# links: ${[...links]
        .sort(([one], [other]) => (one < other ? -1 : 1))
        .map(([job, id]) => `${job}=${id}`)
        .join(' ')}`
    : '';
  if (LINKS_LINE.test(text)) {
    return said ? text.replace(LINKS_LINE, said) : text.replace(new RegExp(LINKS_LINE.source + '\\r?\\n?', 'm'), '');
  }
  return said ? (text.endsWith('\n') || !text ? text : text + eol) + said + eol : text;
}
