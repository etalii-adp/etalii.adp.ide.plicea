/* What the toolbox adds to a workflow, and which job and step a part of the canvas stands for. */
import {
  type Element as Part,
  type Job,
  type Step,
  type Workflow,
  elementOf,
  jobElement,
  stepElement,
  triggerElement,
} from '../format/workflow';
import { type Edited, type StepMade, addJob, addTrigger, newJobId } from '../format/edit';
import { readWorkflow } from '../format/read-workflow';
import { addStep } from '../format/jobs-and-steps';
import type { Adding, ToolHost } from '../../../../../../core/client/common/tool/kit';
import type { WorkflowBox } from '../document';
import { JOBS, STEPS } from './ways';
import { laidOut, placeAt } from './layout';

/* the icon of a step, by what it does */
export const iconOfStep = (step: Step): string =>
  step.uses ? (step.uses.startsWith('actions/checkout@') ? 'branch' : 'plug') : 'code';
/* what a job says under its name: where it runs, how often and where to */
export const underJob = (job: Job): string =>
  [
    job.uses ? 'Calls a workflow' : job.runners || 'No runner yet',
    job.matrix && (job.matrix.runs ? `${job.matrix.runs} runs` : 'matrix'),
    job.environment && `to ${job.environment}`,
  ]
    .filter(Boolean)
    .join(' · ');

export const allOf = (workflow: Workflow): string[] => [
  ...workflow.triggers.map(one => triggerElement(one.event)),
  ...workflow.jobs.flatMap(job => [jobElement(job.id), ...job.steps.map(step => stepElement(job.id, step.at))]),
];

/* the job an element is in, of the first that is selected */
export const jobOfPart = (part: Part | undefined): string | undefined =>
  part?.what === 'job' ? part.id : part?.what === 'step' || part?.what === 'need' ? part.job : undefined;

/* A step added to a job at a place, or after its last; where there is no job that has steps, in a new one. */
function stepAdded(text: string, step: StepMade, on?: { job: string; place?: number }): Edited {
  const workflow = readWorkflow(text);
  const job = on ? workflow.byId.get(on.job) : [...workflow.jobs].reverse().find(one => !one.uses);
  if (job) {
    return addStep(text, job.id, step, on?.place);
  }
  const id = newJobId(workflow, 'Build');
  const made = addJob(text, { id, name: 'Build' });
  return made.refused === undefined ? addStep(made.text, id, step) : made;
}

/* What the Toolbox adds: a step where it was dropped, or after the one that is selected; a job or an event anywhere. */
export function addedFrom(host: ToolHost, box: WorkflowBox, { entry, at, item, picked }: Adding): string {
  const workflow = readWorkflow(box.text);
  const [sort, id] = [entry.slice(0, entry.indexOf('.')), entry.slice(entry.indexOf('.') + 1)];
  let made: Edited | undefined;
  if (sort === 'event') {
    made = addTrigger(box.text, id);
  } else if (sort === 'job') {
    const job = JOBS.find(one => one.id === id)?.made;
    made = job && addJob(box.text, { ...job, id: newJobId(workflow, job.id ?? job.name ?? 'job') });
  } else {
    const step = STEPS.find(one => one.id === id)?.made;
    const part = elementOf(picked.split(' ')[0] ?? '');
    const dropped = at && placeAt(laidOut(workflow, true), at);
    const selected = jobOfPart(part);
    const on = dropped
      ? { job: dropped.job.id, place: dropped.place }
      : !at && selected
        ? { job: selected, ...(part?.what === 'step' ? { place: part.at + 1 } : {}) }
        : undefined;
    made = step && stepAdded(box.text, step, on);
  }
  if (!made) {
    return picked;
  }
  if (made.refused !== undefined) {
    host.problems.failed(item, made.refused);
    return picked;
  }
  box.text = made.text;
  return made.element;
}
