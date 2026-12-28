/* Edits of the jobs and steps of a workflow: their fields, what a job waits for, and their order. */
import {
  type Edited,
  type StepMade,
  countOf,
  freeId,
  jobOf,
  made,
  put,
  readable,
  removeTrigger,
  stepData,
  stepOf,
  typedValue,
} from './edit';
import { LINKS_LINE, type Workflow, elementOf, jobElement, stepElement } from './workflow';
import { type Path, type Plain, type PlainMap, Refused, isPlainMap, nodeAt, parsed } from './splice';
import { insertAt, moveEntry, removeAt, renameKey, setAt, setList } from './set-at';
import { isSeq } from 'yaml';
import { waitsFor } from './check-job';
import { nth } from '../../../../../../core/platform/present';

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
      return { text: setAt(text, ['jobs', id, field], labels.length === 1 ? nth(labels, 0) : labels), element };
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
  (parsed(text).toJS() as { jobs: Record<string, PlainMap> }).jobs[id]?.environment;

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
  return needs.length ? setAt(text, path, needs.length === 1 ? nth(needs, 0) : [...needs]) : removeAt(text, path);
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
