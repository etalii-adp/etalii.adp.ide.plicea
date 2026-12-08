/* The example environment (etalii.adp spec 109, T028, research R9): a part the program's service is given where it
   runs on the examples. It answers what the Status store asks of an environment: which there are, what the run button
   starts, and starting something, which it only notes, newest first, for as long as the service runs. Its words are
   the example's (src/service/backends/_example/status.yaml). A service without the part starts nothing. */
import { RunScope, RunState } from '../../../storage/gen/adp/storage/v1/status_pb';
import { newShortGuid } from '../../../storage/ids';
import { Refused } from '../../../storage/backend';
import { QUEUED_RUNS } from '../../backends/common/catalogue/kinds';
import type { DiskProject } from '../project';
import type { EnvironmentPart } from '../stores/shared';

export interface EnvironmentWords {
  /* the environment things are started on */
  environment: string;
  environments: { name: string; healthy: boolean; note: string }[];
  /* the name of the item the run button starts */
  defaultRun: string;
}
type Started = Awaited<ReturnType<EnvironmentPart['status']>>['runs'];
/* how many of what was started a project keeps */
const KEPT = 20;

export function exampleEnvironment(words: EnvironmentWords): EnvironmentPart {
  /* what was started, by the project */
  const started = new Map<string, Started>();
  const itemsOf = async (disk: DiskProject) => {
    await disk.whole();
    return disk.items(disk.all());
  };
  return {
    async status(disk) {
      const target = (await itemsOf(disk)).find(item => item.name === words.defaultRun);
      return {
        environments: words.environments,
        runs: started.get(disk.id) ?? [],
        defaultRunId: target?.id ?? '',
      };
    },
    async run(disk, itemId, scope) {
      const items = await itemsOf(disk);
      const runs = started.get(disk.id) ?? [];
      started.set(disk.id, runs);
      const on = words.environment;
      const start = (id: string, label: string, queued: boolean): void => {
        runs.unshift({
          id: newShortGuid(),
          itemId: id,
          label,
          environment: on,
          state: queued ? RunState.QUEUED : RunState.RUNNING,
        });
        runs.length = Math.min(runs.length, KEPT);
      };
      if (scope === RunScope.TEST_SUITES) {
        const suites = items.filter(item => QUEUED_RUNS.has(item.kind ?? ''));
        for (const suite of suites) start(suite.id ?? '', suite.name ?? '', true);
        return `${suites.length} test suites queued on ${on}`;
      }
      const target = items.find(item => item.id === itemId);
      if (!target) throw new Refused('unknown', 'That item is not in this project.');
      const queued = QUEUED_RUNS.has(target.kind ?? '');
      start(target.id ?? '', target.name ?? '', queued);
      return scope === RunScope.TARGET
        ? `${target.name} started`
        : `${target.name} ${queued ? 'queued' : 'started'} on ${on}`;
    },
  };
}
