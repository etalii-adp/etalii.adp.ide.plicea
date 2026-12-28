/* A GitHub Actions workflow as its canvas reads it: what starts it, its jobs with what each needs, runs on and does step
   by step, and what is wrong in it. Read from the text of the .yml file as it is, by GitHub's workflow syntax
   (https://docs.github.com/actions/reference/workflows-and-actions/workflow-syntax); the changes are edit.ts's.

   Plicea adds one line, and only where a job was linked with an item of another document: a comment at the end of the
   file (# links: build=<id>), which GitHub does not read. */
import { asText } from '../../../../../../core/platform/texts/as-text';
import { isPlainMap } from './splice';
import { nth } from '../../../../../../core/platform/present';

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
  matrix?: { runs?: number; over: string } | undefined;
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

export const textOf = (value: unknown): string => asText(value);
export const listOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(textOf) : value === null || value === undefined ? [] : [textOf(value)];
export const namedOf = (value: unknown): Named =>
  isPlainMap(value) ? Object.entries(value).map(([key, held]) => [key, textOf(held)] as const) : [];

/* what runs-on says: a label, several, or a group of runners */
const runnerOf = (value: unknown): string =>
  isPlainMap(value)
    ? [value.group, ...listOf(value.labels)].filter(Boolean).map(textOf).join(', ')
    : listOf(value).join(', ');
export const permissionsOf = (value: unknown): string =>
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

/* A trigger as the file writes it. */
export function triggerOf(event: string, value: unknown): Trigger {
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
    return nth(textOf(step.uses).split('@'), 0).replace(/^\.\//, '');
  }
  if (step.run !== undefined) {
    return nth(textOf(step.run).trim().split('\n'), 0);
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

export const jobOf = (id: string, value: unknown): Job => {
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
/* The links between items that are written at the end of the file. */
export function linksIn(text: string): Map<string, string> {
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

export const ROOT_KEYS = [
  'name',
  'run-name',
  'on',
  'permissions',
  'env',
  'defaults',
  'concurrency',
  'cache-mode',
  'jobs',
];
