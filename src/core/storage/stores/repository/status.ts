/* Status: what validation found, the environments, and what was started. */
import {
  CheckProgress,
  RunScope,
  Severity as KeptSeverity,
  Status,
  StatusSnapshotSchema,
  type StatusSnapshot,
} from '../../gen/adp/storage/v1/status_pb';
import type { Link, ProjectCall } from '../../link';
import type { Done } from '../../views/documents';
import type { Item, ItemChecked, Problem, Severity } from '../../views';
import type { SolutionStore } from '../solution';

const severities: Record<number, Severity> = {
  [KeptSeverity.ERROR]: 'error',
  [KeptSeverity.WARNING]: 'warning',
  [KeptSeverity.INFO]: 'info',
};

const progress: Record<number, ItemChecked['state']> = {
  [CheckProgress.OFF]: 'off',
  [CheckProgress.WAITING]: 'waiting',
  [CheckProgress.CHECKING]: 'checking',
  [CheckProgress.CHECKED]: 'checked',
  [CheckProgress.FAILED]: 'failed',
};

export interface EnvironmentInfo {
  readonly name: string;
  readonly healthy: boolean;
  readonly note: string;
}

/* The problems of the open project, its environments, and what the run button starts. */
export class StatusStore {
  revision = 0;
  problems: readonly Problem[] = [];
  environments: readonly EnvironmentInfo[] = [];
  /* what the run button starts until a person picks something else */
  defaultRun: Item | null = null;

  private last: StatusSnapshot | undefined;
  /* how far the check of each item is that has one, by its id */
  private checks: ReadonlyMap<string, ItemChecked> = new Map();

  private readonly call: ProjectCall;
  /* reads it again */
  readonly load: () => Promise<void>;

  private readonly solution: SolutionStore;

  constructor(link: Link, projectId: string, solution: SolutionStore) {
    this.solution = solution;

    this.call = link.of(projectId);
    this.load = link.snapshots(
      'Status',
      projectId,
      StatusSnapshotSchema,
      () => link.of(projectId, true)(Status.method.read),
      snapshot => {
        this.take(snapshot);
      },
    );
    /* a problem names its item wherever it is: once the item arrived, the problem is there */
    solution.onArrived(() => {
      if (this.last) {
        this.take(this.last);
      }
    });
  }

  validate(): Promise<Done> {
    return this.call(Status.method.validate);
  }
  /* starts one item; as the run button's target it is started as it is, without a word on where */
  run(item: Item, asTarget = false): Promise<Done> {
    return this.call(Status.method.run, {
      itemId: item.id,
      scope: asTarget ? RunScope.TARGET : RunScope.ITEM,
    });
  }
  /* the error that keeps a file from being changed, by the file's path from the project's root folder */
  disabling(paths: readonly string[]): Problem | undefined {
    return this.problems.find(problem => problem.disables && paths.some(path => problem.paths.includes(path)));
  }
  /* how far the check of an item's files is, where its tool checks them as a whole */
  checked(item: Item): ItemChecked | undefined {
    return this.checks.get(item.id);
  }
  runTestSuites(): Promise<Done> {
    return this.call(Status.method.run, { scope: RunScope.TEST_SUITES });
  }

  private take(snapshot: StatusSnapshot): void {
    this.last = snapshot;
    this.revision = snapshot.revision;
    this.problems = snapshot.problems.flatMap(problem => {
      const item = this.solution.seek(problem.itemId);
      if (!item) {
        return [];
      }
      const action = problem.action?.path ? { label: problem.action.label, path: problem.action.path } : undefined;
      return [
        {
          severity: severities[problem.severity] ?? 'info',
          message: problem.message,
          item,
          paths: problem.paths,
          disables: problem.disables,
          ...(action ? { action } : {}),
          ...(problem.line ? { line: problem.line, column: problem.column } : {}),
          ...(problem.toolCode ? { toolCode: problem.toolCode } : {}),
          ...(problem.foundBy ? { foundBy: problem.foundBy } : {}),
        },
      ];
    });
    this.checks = new Map(
      snapshot.checks.map(({ itemId, errors, warnings, missing, by, progress: at }) => [
        itemId,
        { state: progress[at] ?? 'waiting', errors, warnings, missing, by },
      ]),
    );
    this.environments = snapshot.environments.map(environment => ({
      name: environment.name,
      healthy: environment.healthy,
      note: environment.note,
    }));
    this.defaultRun = this.solution.seek(snapshot.defaultRunId) ?? null;
  }
}
