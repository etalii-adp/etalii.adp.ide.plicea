/* Where the jobs, steps and events of a workflow are once somebody else changed its text: a job is named by its id, and a
   step by its place in its job, so a step is known again by what it says. */
import { followWords } from '../../../../../../core/client/common/tool/kit';
import type { WorkflowBox } from '../document';
import { readWorkflow } from '../format/read-workflow';
import { jobElement, stepElement, triggerElement } from '../format/workflow';

export const followElements = followWords<WorkflowBox>(box => {
  const { triggers, jobs } = readWorkflow(box.text);
  return [
    ...triggers.map(one => [triggerElement(one.event), triggerElement(one.event)] as const),
    ...jobs.flatMap(job => [
      [jobElement(job.id), jobElement(job.id)] as const,
      ...job.steps.map(
        step =>
          [
            stepElement(job.id, step.at),
            JSON.stringify([step.name, step.id, step.uses, step.run, step.if, step.with]),
          ] as const,
      ),
    ]),
  ];
});
