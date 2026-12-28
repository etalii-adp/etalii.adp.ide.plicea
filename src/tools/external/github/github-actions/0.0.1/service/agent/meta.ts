/* What each function of the GitHub Actions agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  change_workflow: {
    title: 'Change the workflow',
    effect: { does: 'changes' },
    when: 'Use it for what holds for the whole workflow: its name, its permissions, its concurrency group and its environment.',
  },
  set_trigger: {
    title: 'Set what starts it',
    effect: { does: 'changes' },
    when: 'Use it to let an event start the workflow, and to set or clear the filters of one that does.',
    examples: [{ event: 'push', filters: [{ filter: 'branches', values: ['main'] }] }],
  },
  remove_trigger: { title: 'Remove what starts it', effect: { does: 'removes' } },
  add_job: {
    title: 'Add a job',
    effect: { does: 'adds' },
    when: 'Use it to add a job with all its steps in one call, or a job that calls another workflow.',
    examples: [
      {
        job: 'test',
        name: 'Test',
        needs: ['build'],
        steps: [{ uses: 'actions/checkout@v7' }, { name: 'Run the tests', run: 'npm test' }],
      },
    ],
  },
  change_job: {
    title: 'Change a job',
    effect: { does: 'changes' },
    when: 'Use it to rename a job, to change its id, runner, condition, environment or time limit, or which jobs it waits for.',
  },
  remove_job: { title: 'Remove a job', effect: { does: 'removes' } },
  add_step: {
    title: 'Add a step',
    effect: { does: 'adds' },
    when: 'Use it for one step of a job that is there; give a new job its steps with add_job.',
    examples: [
      {
        job: 'build',
        position: 2,
        uses: 'actions/setup-node@v7',
        with: [{ name: 'node-version', value: '24' }],
      },
    ],
  },
  change_step: { title: 'Change a step', effect: { does: 'changes' } },
  move_step: {
    title: 'Move a step',
    effect: { does: 'changes' },
    when: 'Use it to put a step at another place in its job, or in another job.',
  },
  remove_step: { title: 'Remove a step', effect: { does: 'removes' } },
};
