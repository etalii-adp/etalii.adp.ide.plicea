/* What is wrong in a workflow, as GitHub's workflow syntax has it (format/workflow.ts), each in the Problems with its
   line, whoever changed the file: the canvas, an agent, git or an editor outside Plicea. A workflow a job calls by its
   path in this repository is looked for beside the file, which is where GitHub keeps every workflow, and has to say
   that others may call it. */
import type { Finding, FindingChecks } from '../../../../../../../core/platform/service/statement';
import { calledFile, readWorkflow } from '../../format/read-workflow';

export const checks: FindingChecks = async ({ text, beside }) => {
  const workflow = readWorkflow(text);
  const found: Finding[] = workflow.findings.map(({ message, severity, line }) => ({ message, severity, line }));
  if (!beside) {
    return found;
  }
  const lines = text.split('\n');
  for (const job of workflow.jobs) {
    const file = calledFile(job);
    if (file === undefined) {
      continue;
    }
    const called = await beside(file);
    const at = lines.findIndex(line => line.includes(job.uses));
    const line = at < 0 ? 1 : at + 1;
    if (called === undefined) {
      found.push({
        message: `${job.id} calls ${file}, and there is no such file beside this one.`,
        severity: 'error',
        line,
      });
    } else if (!readWorkflow(called).triggers.some(one => one.event === 'workflow_call')) {
      found.push({
        message: `${job.id} calls ${file}, which no workflow can call: its on has no workflow_call.`,
        severity: 'error',
        line,
      });
    }
  }
  return found;
};
