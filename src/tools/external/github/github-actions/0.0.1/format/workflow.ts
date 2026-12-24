/* A GitHub Actions workflow as its canvas reads it: what starts it, its jobs with what each needs, runs on and does step
   by step, and what is wrong in it. Read from the text of the .yml file as it is, by GitHub's workflow syntax
   (https://docs.github.com/actions/reference/workflows-and-actions/workflow-syntax); the changes are edit.ts's.

   Plicea adds one line, and only where a job was linked with an item of another document: a comment at the end of the
   file (# links: build=<id>), which GitHub does not read. */
import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Document, type Node, type Pair } from 'yaml';
import { eventOf } from './events';
import { isPlainMap, type Path } from './splice';

/** What is wrong in a workflow, where, and the element of the canvas it is about. */
export interface Finding {
  severity: 'error' | 'warning';
  message: string;
  line: number;
  element?: string;
}
export type Named = ReadonlyArray<readonly [name: string, value: string]>;
export interface Trigger {
  event: string;
  /* its filters in a few words, as the canvas shows them */
  detail: string;
  /* its filters, each with what is listed under it */
  filters: ReadonlyMap<string, readonly string[]>;
  /* the times of a schedule */
  crons: readonly string[];
}
export interface Step {
  /* its job and its place among the steps there, from 0 */
  job: string;
  at: number;
  /* what it is called, or what GitHub would call it */
  title: string;
  name: string;
  id: string;
  /* what it runs: the action it uses or its commands; neither for a step of another kind, as one that waits */
  uses: string;
  run: string;
  if: string;
  with: Named;
  env: Named;
  shell: string;
  directory: string;
  /* the keys it has, as they are written */
  keys: readonly string[];
}
export interface Job {
  id: string;
  /* what it is called: its name, without what is only known when it runs, or its id */
  title: string;
  name: string;
  needs: readonly string[];
  runsOn: string;
  /* the runners it runs on: those of its matrix, where it takes them from there */
  runners: string;
  if: string;
  /* the workflow it calls, where it has no steps of its own */
  uses: string;
  with: Named;
  env: Named;
  environment: string;
  timeout: string;
  /* its matrix: how many times it runs, where that can be counted, and what it runs over */
  matrix?: { runs?: number; over: string };
  steps: readonly Step[];
  keys: readonly string[];
}
export interface Workflow {
  name: string;
  triggers: readonly Trigger[];
  jobs: readonly Job[];
  byId: ReadonlyMap<string, Job>;
  permissions: string;
  concurrency: string;
  env: Named;
  /* the id each linked job shares with items of other documents */
  links: ReadonlyMap<string, string>;
  /* why the file cannot be shown at all: it is no YAML, or no mapping */
  broken?: string;
  findings: readonly Finding[];
}

/* the elements of the canvas, as the page names what is selected */
export const WORKFLOW = 'w';
export const triggerElement = (event: string): string => `t.${event}`;
export const jobElement = (id: string): string => `j.${id}`;
export const needElement = (job: string, need: string): string => `n.${job}.${need}`;
export const stepElement = (job: string, at: number): string => `s.${job}.${at}`;
/** What an element of the canvas is: an id of a job has no dot in it. */
export type Element =
  | { what: 'workflow' }
  | { what: 'trigger'; event: string }
  | { what: 'job'; id: string }
  | { what: 'step'; job: string; at: number }
  | { what: 'need'; job: string; need: string };
/* Reads an element id of the canvas back into what it stands for, or undefined when it names nothing. */
export function elementOf(element: string): Element | undefined {
  if (element === WORKFLOW) {
    return { what: 'workflow' };
  }
  const [sort, name, at] = element.split('.');
  if (sort === 't' && name) {
    return { what: 'trigger', event: name };
  }
  if (sort === 'j' && name) {
    return { what: 'job', id: name };
  }
  if (sort === 'n' && name && at) {
    return { what: 'need', job: name, need: at };
  }
  return sort === 's' && name && at !== undefined ? { what: 'step', job: name, at: Number(at) } : undefined;
}

/* ---- values in words ------------------------------------------------------------------------------------------- */

const textOf = (value: unknown): string =>
  value === null || value === undefined
    ? ''
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value as string | number | boolean);
const listOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(textOf) : value === null || value === undefined ? [] : [textOf(value)];
const namedOf = (value: unknown): Named =>
  isPlainMap(value) ? Object.entries(value).map(([key, held]) => [key, textOf(held)] as const) : [];

/* what runs-on says: a label, several, or a group of runners */
const runnerOf = (value: unknown): string =>
  isPlainMap(value)
    ? [value.group, ...listOf(value.labels)].filter(Boolean).map(textOf).join(', ')
    : listOf(value).join(', ');
const permissionsOf = (value: unknown): string =>
  isPlainMap(value)
    ? Object.entries(value)
        .map(([scope, access]) => `${scope}: ${textOf(access)}`)
        .join(', ') || 'none'
    : textOf(value);

function matrixOf(strategy: unknown): Job['matrix'] {
  if (!isPlainMap(strategy) || strategy.matrix === undefined) {
    return undefined;
  }
  const matrix: unknown = strategy.matrix;
  if (!isPlainMap(matrix)) {
    return { over: textOf(matrix) };
  }
  const { include, exclude, ...axes } = matrix;
  const names = Object.keys(axes);
  const over = names.length
    ? names.join(' × ')
    : [...new Set(listMaps(include).flatMap(one => Object.keys(one)))].slice(0, 3).join(', ');
  const counts = Object.values(axes).map(axis => (Array.isArray(axis) ? axis.length : undefined));
  if (counts.some(count => count === undefined) || typeof include === 'string' || exclude !== undefined) {
    return { over };
  }
  const product = names.length ? counts.reduce<number>((all, count) => all * (count ?? 1), 1) : 0;
  /* an include adds a run of its own only where it gives an axis a value no run has */
  const added = listMaps(include).filter(one =>
    names.length
      ? names.some(name => name in one && !(axes[name] as unknown[]).some(value => textOf(value) === textOf(one[name])))
      : true,
  ).length;
  return { runs: product + added, over };
}
const listMaps = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value) ? (value as unknown[]).filter(isPlainMap) : [];

function triggerOf(event: string, value: unknown): Trigger {
  const crons = event === 'schedule' ? listMaps(value).map(one => textOf(one.cron)) : [];
  const filters = new Map<string, readonly string[]>();
  if (isPlainMap(value)) {
    for (const [key, held] of Object.entries(value)) {
      filters.set(key, isPlainMap(held) ? Object.keys(held) : listOf(held));
    }
  }
  const detail = crons.length
    ? crons.join(', ')
    : [...filters]
        .map(([key, held]) =>
          key === 'branches' || key === 'tags' ? held.join(', ') : `${key.replace('-', ' ')}: ${held.join(', ')}`,
        )
        .join(' · ');
  return { event, detail, filters, crons };
}

/* a step without a name is called as GitHub calls it: after its action, or the first line of its commands */
function titleOf(step: Record<string, unknown>): string {
  if (textOf(step.name)) {
    return textOf(step.name);
  }
  if (step.uses !== undefined) {
    return textOf(step.uses).split('@')[0].replace(/^\.\//, '');
  }
  if (step.run !== undefined) {
    return textOf(step.run).trim().split('\n')[0];
  }
  const key = ['wait', 'wait-all', 'cancel', 'parallel'].find(one => one in step);
  return key ? key.replace('-', ' ') : 'An empty step';
}

const stepOf = (job: string, value: unknown, at: number): Step => {
  const step = isPlainMap(value) ? (value as Record<string, unknown>) : {};
  return {
    job,
    at,
    title: titleOf(step),
    name: textOf(step.name),
    id: textOf(step.id),
    uses: textOf(step.uses),
    run: textOf(step.run),
    if: textOf(step.if),
    with: namedOf(step.with),
    env: namedOf(step.env),
    shell: textOf(step.shell),
    directory: textOf(step['working-directory']),
    keys: Object.keys(step),
  };
};

/* a name as "Test (${{ matrix.os }})", which GitHub fills in as the job runs, is "Test" until then */
const nameBefore = (name: string): string =>
  name.includes('${{')
    ? name
        .replace(/\$\{\{[^}]*\}\}/g, '')
        .replace(/\([ \t]*\)/g, '')
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
    : name;

/* the runners a job takes from its matrix, each once */
function runnersOf(runsOn: string, strategy: unknown): string {
  const key = /^\$\{\{ *matrix\.([\w-]+) *\}\}$/.exec(runsOn)?.[1];
  const matrix = isPlainMap(strategy) ? strategy.matrix : undefined;
  if (!key || !isPlainMap(matrix)) {
    return runsOn;
  }
  const axis = Array.isArray(matrix[key]) ? (matrix[key] as unknown[]) : [];
  const all = [...axis, ...listMaps(matrix.include).map(one => one[key])].map(textOf).filter(Boolean);
  return [...new Set(all)].join(', ') || runsOn;
}

const jobOf = (id: string, value: unknown): Job => {
  const job = isPlainMap(value) ? (value as Record<string, unknown>) : {};
  return {
    id,
    title: nameBefore(textOf(job.name)) || id,
    name: textOf(job.name),
    needs: listOf(job.needs),
    runsOn: runnerOf(job['runs-on']),
    runners: runnersOf(runnerOf(job['runs-on']), job.strategy),
    if: textOf(job.if),
    uses: textOf(job.uses),
    with: namedOf(job.with),
    env: namedOf(job.env),
    environment: isPlainMap(job.environment) ? textOf(job.environment.name) : textOf(job.environment),
    timeout: textOf(job['timeout-minutes']),
    matrix: matrixOf(job.strategy),
    steps: Array.isArray(job.steps) ? (job.steps as unknown[]).map((step, at) => stepOf(id, step, at)) : [],
    keys: Object.keys(job),
  };
};

/* ---- the line of links ----------------------------------------------------------------------------------------- */

export const LINKS_LINE = /^#[ \t]*links:([^\r\n]*)$/m;
function linksIn(text: string): Map<string, string> {
  const links = new Map<string, string>();
  for (const one of (LINKS_LINE.exec(text)?.[1] ?? '').trim().split(/\s+/)) {
    const [job, id] = one.split('=');
    if (job && id) {
      links.set(job, id);
    }
  }
  return links;
}

/* ---- what is wrong --------------------------------------------------------------------------------------------- */

const ROOT_KEYS = ['name', 'run-name', 'on', 'permissions', 'env', 'defaults', 'concurrency', 'cache-mode', 'jobs'];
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
function circleOf(jobs: readonly Job[]): string[] {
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

class Checked {
  readonly findings: Finding[] = [];
  constructor(
    private readonly document: Document,
    private readonly lines: LineCounter,
  ) {}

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

function checkTriggers(checked: Checked, root: Record<string, unknown>, triggers: readonly Trigger[]): void {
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

function checkJob(checked: Checked, workflow: Workflow, job: Job, value: unknown): void {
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
  const spoken = new Set([...JSON.stringify(value).matchAll(/\bneeds\.([A-Za-z_][\w-]*)/g)].map(match => match[1]));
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

/* ---- the whole --------------------------------------------------------------------------------------------------- */

const EMPTY: Workflow = {
  name: '',
  triggers: [],
  jobs: [],
  byId: new Map(),
  permissions: '',
  concurrency: '',
  env: [],
  links: new Map(),
  findings: [],
};
const brokenBy = (message: string, line: number): Workflow => ({
  ...EMPTY,
  broken: message,
  findings: [{ severity: 'error', message, line }],
});

/** A workflow from the text of its file. A file that is no YAML answers why, and nothing of it. */
export function readWorkflow(text: string): Workflow {
  const lines = new LineCounter();
  const document = parseDocument(text, { schema: 'core', version: '1.2', lineCounter: lines, prettyErrors: false });
  const wrong = document.errors[0];
  if (wrong) {
    return brokenBy(`It is not YAML: ${wrong.message}`, lines.linePos(wrong.pos[0]).line);
  }
  let root: unknown;
  try {
    root = document.toJS();
  } catch (error) {
    return brokenBy(error instanceof Error ? error.message : String(error), 1);
  }
  if (root !== null && root !== undefined && !isPlainMap(root)) {
    return brokenBy('It is no workflow: it holds no key with a value, as on: and jobs:.', 1);
  }
  const held = (root ?? {}) as Record<string, unknown>;
  const triggers = isPlainMap(held.on)
    ? Object.entries(held.on).map(([event, value]) => triggerOf(event, value))
    : listOf(held.on).map(event => triggerOf(event, null));
  const jobs = isPlainMap(held.jobs) ? Object.entries(held.jobs).map(([id, value]) => jobOf(id, value)) : [];
  const workflow: Workflow = {
    name: textOf(held.name),
    triggers,
    jobs,
    byId: new Map(jobs.map(job => [job.id, job])),
    permissions: permissionsOf(held.permissions),
    concurrency: isPlainMap(held.concurrency) ? textOf(held.concurrency.group) : textOf(held.concurrency),
    env: namedOf(held.env),
    links: linksIn(text),
    findings: [],
  };
  const checked = new Checked(document, lines);
  checked.keys([], held, ROOT_KEYS, 'The workflow', WORKFLOW);
  checkTriggers(checked, held, triggers);
  if (!jobs.length) {
    checked.say('error', ['jobs'], 'The workflow has no jobs yet.', WORKFLOW);
  }
  for (const job of jobs) {
    checkJob(checked, workflow, job, (held.jobs as Record<string, unknown>)[job.id]);
  }
  const circle = circleOf(jobs);
  if (circle.length) {
    checked.say(
      'error',
      ['jobs', circle[0], 'needs'],
      `${circle.join(', ')} wait for each other in a circle, so none of them ever starts.`,
      jobElement(circle[0]),
    );
  }
  return { ...workflow, findings: checked.findings };
}

/** The file of this repository a job calls, by its name in .github/workflows, or nothing. */
export const calledFile = (job: Job): string | undefined =>
  /^\.\/\.github\/workflows\/([^/]+\.ya?ml)$/.exec(job.uses)?.[1];

/** A count and what is counted, in words. */
export const counted = (count: number, one: string, more = `${one}s`): string => `${count} ${count === 1 ? one : more}`;
