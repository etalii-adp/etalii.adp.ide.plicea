/* What is wrong with a workflow: keys nobody knows, a job that waits for itself, a trigger that never fires. */
import {
  type Finding,
  type Job,
  type Step,
  type Trigger,
  WORKFLOW,
  type Workflow,
  jobElement,
  stepElement,
  triggerElement,
} from './workflow';
import { type Document, type LineCounter, type Node, type Pair, isMap, isScalar, isSeq } from 'yaml';
import { type Path, isPlainMap } from './splice';
import { eventOf } from './events';
import { nth } from '../../../../../../core/platform/present';

const JOB_KEYS = [
  'name',
  'permissions',
  'needs',
  'if',
  'runs-on',
  'snapshot',
  'environment',
  'concurrency',
  'cache-mode',
  'outputs',
  'env',
  'defaults',
  'steps',
  'timeout-minutes',
  'strategy',
  'continue-on-error',
  'container',
  'services',
];
const CALL_KEYS = [
  'name',
  'permissions',
  'needs',
  'if',
  'uses',
  'with',
  'secrets',
  'strategy',
  'concurrency',
  'cache-mode',
];
/* what a step does, of which it has one */
const STEP_DOES = ['uses', 'run', 'wait', 'wait-all', 'cancel', 'parallel'];
const STEP_KEYS = [
  ...STEP_DOES,
  'id',
  'if',
  'name',
  'working-directory',
  'shell',
  'with',
  'env',
  'continue-on-error',
  'timeout-minutes',
  'background',
];
export const JOB_ID = /^[A-Za-z_][\w-]*$/;
/* an action of a repository with the version it is used at */
const VERSIONED = /^[\w.-]+\/[\w./-]+@\S+$/;
const CRON =
  /^(?:(?:\*|\d+(?:-\d+)?)(?:\/\d+)?(?:,(?:\*|\d+(?:-\d+)?)(?:\/\d+)?)*\s+){3}(?:[\dA-Z*,/-]+)\s+(?:[\dA-Z*,/-]+)$/i;
export const isCron = (cron: string): boolean => CRON.test(cron.trim());

/* the jobs that wait for each other in a circle */
export function circleOf(jobs: readonly Job[]): string[] {
  const left = new Map(jobs.map(job => [job.id, job.needs]));
  let went = true;
  while (went) {
    went = false;
    for (const [id, needs] of left) {
      if (!needs.some(need => left.has(need))) {
        left.delete(id);
        went = true;
      }
    }
  }
  /* what only waits behind the circle is not of it */
  return [...left.keys()].filter(id => reaches(left, id, id));
}
function reaches(needs: ReadonlyMap<string, readonly string[]>, from: string, to: string): boolean {
  const seen = new Set<string>();
  const next = [...(needs.get(from) ?? [])];
  while (next.length) {
    const id = next.pop() as string;
    if (id === to) {
      return true;
    }
    if (!seen.has(id)) {
      seen.add(id);
      next.push(...(needs.get(id) ?? []));
    }
  }
  return false;
}
/** Whether a job waits for another, directly or through others. */
export const waitsFor = (workflow: Workflow, job: string, other: string): boolean =>
  reaches(new Map(workflow.jobs.map(one => [one.id, one.needs])), job, other);

/* What is gathered while a workflow is checked. */
export class Checked {
  readonly findings: Finding[] = [];
  private readonly document: Document;
  private readonly lines: LineCounter;

  constructor(document: Document, lines: LineCounter) {
    this.document = document;
    this.lines = lines;
  }

  /* the line of a key, or of the entry, at a path; the nearest above it that is there */
  lineAt(path: Path): number {
    let node = this.document.contents as Node | null | undefined;
    let at = node?.range?.[0] ?? 0;
    for (const step of path) {
      if (isMap(node)) {
        const pair: Pair | undefined = node.items.find(
          one => isScalar(one.key) && String(one.key.value) === String(step),
        );
        if (!pair) {
          break;
        }
        at = (pair.key as Node).range?.[0] ?? at;
        node = pair.value as Node | null;
      } else if (isSeq(node)) {
        node = node.items[Number(step)] as Node | undefined;
        at = node?.range?.[0] ?? at;
      } else {
        break;
      }
    }
    return this.lines.linePos(at).line;
  }
  say(severity: Finding['severity'], path: Path, message: string, element?: string): void {
    this.findings.push({ severity, message, line: this.lineAt(path), ...(element ? { element } : {}) });
  }
  keys(path: Path, value: Record<string, unknown>, known: readonly string[], what: string, element?: string): void {
    for (const key of Object.keys(value)) {
      if (!known.includes(key)) {
        this.say('error', [...path, key], `${what} has a key GitHub does not know: ${key}.`, element);
      }
    }
  }
}

/* Checks when a workflow starts. */
export function checkTriggers(checked: Checked, root: Record<string, unknown>, triggers: readonly Trigger[]): void {
  if (!triggers.length) {
    checked.say('error', ['on'], 'Nothing starts this workflow: on names no event.', WORKFLOW);
  }
  for (const { event, crons, filters } of triggers) {
    const element = triggerElement(event);
    const path = ['on', event];
    const known = eventOf(event);
    if (!known) {
      checked.say('warning', path, `${event} is no event GitHub is known to have.`, element);
      continue;
    }
    if (event === 'schedule') {
      if (!crons.length) {
        checked.say('error', path, 'A schedule needs a time: a list of cron: entries.', element);
      }
      crons.forEach((cron, at) => {
        if (!isCron(cron)) {
          checked.say(
            'error',
            [...path, at, 'cron'],
            `"${cron}" is no time GitHub reads: it has five parts, minute, hour, day, month and weekday, as 0 6 * * 1.`,
            element,
          );
        }
      });
      continue;
    }
    for (const key of filters.keys()) {
      if (!known.filters.includes(key)) {
        checked.say('error', [...path, key], `${event} takes no ${key}.`, element);
      }
    }
    for (const key of ['branches', 'tags', 'paths']) {
      if (filters.has(key) && filters.has(`${key}-ignore`)) {
        checked.say(
          'error',
          [...path, `${key}-ignore`],
          `${event} has both ${key} and ${key}-ignore; GitHub takes one of them.`,
          element,
        );
      }
    }
  }
  if (
    isPlainMap(root.on) &&
    'workflow_run' in root.on &&
    !triggers.find(one => one.event === 'workflow_run')?.filters.get('workflows')?.length
  ) {
    checked.say(
      'error',
      ['on', 'workflow_run'],
      'workflow_run needs workflows: the names of the workflows it waits for.',
      triggerElement('workflow_run'),
    );
  }
}

function checkStep(checked: Checked, job: Job, step: Step, value: unknown, ids: Set<string>): void {
  const element = stepElement(job.id, step.at);
  const path = ['jobs', job.id, 'steps', step.at];
  const where = `Step ${step.at + 1} of ${job.id}`;
  if (!isPlainMap(value)) {
    checked.say('error', path, `${where} is no mapping of keys to values.`, element);
    return;
  }
  checked.keys(path, value, STEP_KEYS, where, element);
  const does = STEP_DOES.filter(key => key in value);
  if (!does.length) {
    checked.say('error', path, `${where} does nothing: it needs run, for commands, or uses, for an action.`, element);
  } else if (does.length > 1) {
    checked.say('error', path, `${where} has both ${does.join(' and ')}; a step does one thing.`, element);
  }
  if ('run' in value && !step.run.trim()) {
    checked.say('error', [...path, 'run'], `${where} runs no command yet.`, element);
  }
  if ('uses' in value && !/^(\.\/|docker:\/\/)/.test(step.uses) && !VERSIONED.test(step.uses)) {
    checked.say(
      'error',
      [...path, 'uses'],
      `${where} uses "${step.uses}", which is no action with a version, as actions/checkout@v7.`,
      element,
    );
  }
  for (const key of ['shell', 'working-directory']) {
    if (key in value && !('run' in value)) {
      checked.say('error', [...path, key], `${where} has ${key}, which only a step that runs commands takes.`, element);
    }
  }
  if (step.id) {
    if (ids.has(step.id)) {
      checked.say('error', [...path, 'id'], `${job.id} has two steps with the id ${step.id}.`, element);
    }
    ids.add(step.id);
  }
}

/* Checks a job and its steps. */
export function checkJob(checked: Checked, workflow: Workflow, job: Job, value: unknown): void {
  const element = jobElement(job.id);
  const path = ['jobs', job.id];
  if (!isPlainMap(value)) {
    checked.say('error', path, `${job.id} is no mapping of keys to values.`, element);
    return;
  }
  if (!JOB_ID.test(job.id)) {
    checked.say(
      'error',
      path,
      `"${job.id}" cannot be the id of a job: it starts with a letter or _ and holds letters, digits, - and _.`,
      element,
    );
  }
  const calls = 'uses' in value;
  checked.keys(
    path,
    value,
    calls ? CALL_KEYS : JOB_KEYS,
    calls ? `${job.id}, which calls a workflow,` : job.id,
    element,
  );
  for (const need of job.needs) {
    if (!workflow.byId.has(need)) {
      checked.say('error', [...path, 'needs'], `${job.id} needs ${need}, and there is no such job.`, element);
    }
  }
  if (calls) {
    if (
      !/^\.\/\.github\/workflows\/[^/]+\.ya?ml$/.test(job.uses) &&
      !/^[\w.-]+\/[\w.-]+\/\.github\/workflows\/[^/]+\.ya?ml@\S+$/.test(job.uses)
    ) {
      checked.say(
        'error',
        [...path, 'uses'],
        `${job.id} calls "${job.uses}", which is no workflow, as ./.github/workflows/build.yml or owner/repository/.github/workflows/build.yml@v1.`,
        element,
      );
    }
    return;
  }
  if (!job.runsOn) {
    checked.say('error', path, `${job.id} does not say what it runs on: runs-on, as ubuntu-latest.`, element);
  }
  if (!Array.isArray(value.steps) || !value.steps.length) {
    checked.say('error', [...path, 'steps'], `${job.id} has no steps yet.`, element);
    return;
  }
  const ids = new Set<string>();
  job.steps.forEach(step => {
    checkStep(checked, job, step, (value.steps as unknown[])[step.at], ids);
  });
  /* what a job reads of another it does not wait for is empty */
  const spoken = new Set(
    [...JSON.stringify(value).matchAll(/\bneeds\.([A-Za-z_][\w-]*)/g)].map(match => nth(match, 1)),
  );
  for (const read of spoken) {
    if (!job.needs.includes(read)) {
      checked.say(
        'warning',
        path,
        `${job.id} reads needs.${read}, and does not list ${read} in its needs, so it is empty.`,
        element,
      );
    }
  }
}
