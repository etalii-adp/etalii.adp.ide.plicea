/* Reads the file of a workflow into its triggers, jobs and steps, with what is wrong with it. */
import {
  type Job,
  ROOT_KEYS,
  WORKFLOW,
  type Workflow,
  jobElement,
  jobOf,
  linksIn,
  listOf,
  namedOf,
  permissionsOf,
  textOf,
  triggerOf,
} from './workflow';
import { LineCounter, parseDocument } from 'yaml';
import { isPlainMap } from './splice';
import { Checked, checkJob, checkTriggers, circleOf } from './check-job';
import { nth } from '../../../../../../core/platform/present';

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
      ['jobs', nth(circle, 0), 'needs'],
      `${circle.join(', ')} wait for each other in a circle, so none of them ever starts.`,
      jobElement(nth(circle, 0)),
    );
  }
  return { ...workflow, findings: checked.findings };
}

/** The file of this repository a job calls, by its name in .github/workflows, or nothing. */
export const calledFile = (job: Job): string | undefined =>
  /^\.\/\.github\/workflows\/([^/]+\.ya?ml)$/.exec(job.uses)?.[1];

/** A count and what is counted, in words. */
export const counted = (count: number, one: string, more = `${one}s`): string => `${count} ${count === 1 ? one : more}`;
