/* Status, as the program answers it (FR-024 to FR-026, research R19): the errors of the project's files, each with the
   files it touches, and nothing else. An error is found when the files are read and is gone when the same read no
   longer finds it. Something is started only where an environment is connected (shared.ts, EnvironmentPart): the
   program on a computer has none. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import { ignored } from '../../../log';
import { textOrder } from '../../../platform/texts/order';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../calls/core';
import type { DiskError, ErrorCode } from '../../../disk/errors';
import {
  CheckProgress,
  Severity,
  Status,
  type ItemCheckSchema,
  type ProblemSchema,
} from '../../../storage/gen/adp/storage/v1/status_pb';
import type { DiskProject } from '../project';
import type { Opened } from './faces';
import type { EnvironmentPart, Workspace } from './shared';
import { agentFunctionFaults, faultSaid } from '../agent/schemas';

type ProblemInit = MessageInitShape<typeof ProblemSchema>;

/* The errors that are repaired in the text of a file, which the error panel opens as text: a settings file, and a file
   that holds a conflict. What is wrong with a file that is not text, a kind or a name is not repaired by typing. */
export const AS_TEXT: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'duplicate-id',
  'id-mismatch',
  'gone',
  'unreadable-settings',
  'conflict',
  /* a link that cannot be followed is put right in its own file, where it names what it follows */
  'link',
]);
export const OPEN_AS_TEXT = 'Open as Text';

/* the element a path is, or is in, as far as the project was read */
export function elementAt(disk: DiskProject, path: string): string {
  for (let at = path; at; at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '') {
    const node = disk.at(at);
    if (node) {
      return node.id;
    }
  }
  return disk.root.id;
}
const problemOf = (disk: DiskProject, error: DiskError): ProblemInit => ({
  severity: Severity.ERROR,
  message: error.message,
  /* a problem is about an element: the one the error names, or the one its first file is or is in */
  itemId: error.itemId && disk.node(error.itemId) ? error.itemId : elementAt(disk, error.paths[0] ?? ''),
  paths: error.paths,
  disables: true,
  code: error.code,
  ...((AS_TEXT.has(error.code) || error.asText) && error.paths[0]
    ? { action: { label: OPEN_AS_TEXT, path: error.paths[0] } }
    : {}),
});
/* the files git says are in conflict (git/program/status.ts, beside what git reads) */
export { conflictedIn } from '../../../git/program/status/watched-root';
import { conflictedIn } from '../../../git/program/status/watched-root';
/* A file git has in conflict is an error until git has it as resolved (FR-026). One that holds git's markers is said
   as that already; one that holds none, as a file one side deleted or one that is no text, is said here. */
const inConflict = (disk: DiskProject, path: string): ProblemInit => ({
  severity: Severity.ERROR,
  message: `${path} is in a conflict that is not resolved.`,
  itemId: elementAt(disk, path),
  paths: [path],
  disables: true,
  code: 'conflict',
});
/* what is wrong in a project's files, the files git has in conflict, and what its root folder lacks; whole() has to be
   over for all of it */
export const problemsOf = (disk: DiskProject, conflicted: readonly string[] = []): ProblemInit[] => [
  ...disk.errors().map(error => problemOf(disk, error)),
  ...conflicted
    .filter(path => !disk.errors().some(error => error.code === 'conflict' && error.paths.includes(path)))
    .map(path => inConflict(disk, path)),
  ...disk.warnings().map((warning): ProblemInit => ({
    severity: warning.error ? Severity.ERROR : Severity.WARNING,
    message: warning.message,
    /* where in its file a tool's check found it, which Problems open the file as text at */
    ...(warning.line ? { line: warning.line, column: warning.column ?? 0 } : {}),
    /* what a tool's check found is of the element whose file it is in, and is put right in its text */
    itemId: warning.itemId && disk.node(warning.itemId) ? warning.itemId : disk.root.id,
    paths: [warning.path],
    ...(warning.itemId ? { action: { label: OPEN_AS_TEXT, path: warning.path } } : {}),
  })),
  ...disk.notices.map((message): ProblemInit => ({ severity: Severity.WARNING, message, itemId: disk.root.id })),
];

/* what the checks of the items that are folders found (../checks/folder-checks.ts): each of the file it is in, or of the item as a whole */
const checkedOf = ({ disk, checks }: Pick<Opened, 'disk' | 'checks'>): ProblemInit[] =>
  checks.found().map(({ itemId, path, message, severity, line, column, code }): ProblemInit => ({
    severity: severity === 'error' ? Severity.ERROR : Severity.WARNING,
    message,
    itemId: path ? elementAt(disk, path) : itemId,
    ...(code ? { toolCode: code } : {}),
    ...(path ? { paths: [path], action: { label: OPEN_AS_TEXT, path } } : {}),
    ...(line ? { line, column: column ?? 0 } : {}),
  }));
/* What the services of tools told is wrong in files (../checks/told-findings.ts), each of the element its file is or is in.
   One that a check found as well, at the same place of the same file in the same words, is listed once: the check's. */
const SEVERITY = { error: Severity.ERROR, warning: Severity.WARNING, remark: Severity.INFO } as const;
const placeOf = (one: ProblemInit): string =>
  JSON.stringify([one.paths?.[0] ?? '', one.line ?? 0, one.column ?? 0, one.message]);
function toldOf({ disk, told }: Pick<Opened, 'disk' | 'told'>, beside: readonly ProblemInit[]): ProblemInit[] {
  const listed = new Set(beside.map(placeOf));
  const all: ProblemInit[] = [];
  for (const { file, source, severity, message, line, column, code } of told.found()) {
    const one: ProblemInit = {
      severity: SEVERITY[severity],
      message,
      itemId: elementAt(disk, file),
      /* a finding of no file is of the project as a whole, as why a language service stopped */
      ...(file ? { paths: [file], action: { label: OPEN_AS_TEXT, path: file } } : {}),
      ...(line ? { line, column } : {}),
      foundBy: source,
      ...(code ? { toolCode: code } : {}),
    };
    const place = placeOf(one);
    if (!listed.has(place)) {
      listed.add(place);
      all.push(one);
    }
  }
  return all;
}

const PROGRESS = {
  off: CheckProgress.OFF,
  waiting: CheckProgress.WAITING,
  checking: CheckProgress.CHECKING,
  checked: CheckProgress.CHECKED,
  failed: CheckProgress.FAILED,
} as const;

/** What the Status of a project says: what is wrong in its files and what git has in conflict, then what an
    environment that is connected finds wrong, with its environments and what was started on it. */
export async function statusOf(
  workspace: Workspace,
  project: Pick<Opened, 'disk' | 'conflicted' | 'checks' | 'told'>,
): Promise<
  { problems: ProblemInit[]; checks: Array<MessageInitShape<typeof ItemCheckSchema>> } & Partial<
    Awaited<ReturnType<EnvironmentPart['status']>>
  >
> {
  const of = await workspace.parts?.environment?.status(project.disk);
  /* what went wrong in finding and loading the versions of tools the project chose, and a version that is not run
     because a tool it needs, or that needs it, does not fit (tool-loading.ts) */
  const tools = (workspace.tools?.problemsOf(project.disk.id) ?? []).map(({ message, error }): ProblemInit => ({
    severity: error ? Severity.ERROR : Severity.WARNING,
    message,
    itemId: project.disk.root.id,
  }));
  /* a function of a tool that the agent is not offered, as a model's API would refuse its parameters (agent/schemas.ts) */
  const functions = agentFunctionFaults().map(({ name, faults }): ProblemInit => ({
    severity: Severity.ERROR,
    message: faultSaid(name, faults),
    itemId: project.disk.root.id,
  }));
  const checked = [...problemsOf(project.disk, project.conflicted), ...checkedOf(project)];
  return {
    ...of,
    checks: project.checks
      .states()
      .map(({ state, missing, ...one }) => ({ ...one, missing: [...missing], progress: PROGRESS[state] })),
    problems: [...checked, ...toldOf(project, checked), ...tools, ...functions, ...(of?.problems ?? [])],
  };
}

/* Has the workspace's server answer the calls of Status: the problems, the environments and what git says of a
   project. */
export function serveStatus(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  /* what git said first of the conflicts of a project, once for all who asked before it did */
  const conflictsFound = async (project: Opened, found: string[]): Promise<void> => {
    if (project.conflictsKnown || project.stopped) {
      return;
    }
    project.conflictsKnown = true;
    if (found.join('\n') === project.conflicted.join('\n')) {
      return;
    }
    project.conflicted = found;
    await workspace.opened.tellStatus(project);
  };

  server.on(
    Status.method.read,
    async (request, call) => {
      const project = await opened(request, call);
      const { disk, revisions } = project;
      /* of a large project this is what its levels say; what its files say follows when they were looked at */
      await disk.ready();
      project.checks.want();
      /* Which files are in conflict is git's to say, which takes a second or more where the project was just opened: a
         page that opens it is told what else is wrong, and of the conflicts, where there are any, once git said so. */
      const conflicts = Promise.all(
        [project.git, ...project.roots.values()].map(root => root.state().then(conflictedIn, (): string[] => [])),
      ).then(found => found.flat().sort(textOrder));
      if (project.conflictsKnown) {
        project.conflicted = await conflicts;
      } else {
        void conflicts.then(found => conflictsFound(project, found)).catch(ignored('workspace/stores/status'));
      }
      return { revision: revisions.status, ...(await statusOf(workspace, project)) };
    },
    true,
  );

  /* validating reads the project's files again, and tells what is another */
  server.on(
    Status.method.validate,
    async (request, call) => {
      const project = await opened(request, call);
      const { disk } = project;
      await disk.whole();
      const levels = disk.all().filter(node => node.held);
      await workspace.opened.changed(
        disk.id,
        levels.map(node => (node.path ? node.path + '/.' : '.')),
      );
      const { problems: found } = await statusOf(workspace, project);
      const count = (severity: Severity): number => found.filter(problem => problem.severity === severity).length;
      return {
        message: `Read ${disk.all().length - 1} items again: ${count(Severity.ERROR)} errors, ${count(Severity.WARNING)} warnings`,
      };
    },
    true,
  );

  /* started on the environment that is connected, and told to every window; without one nothing is started */
  server.on(Status.method.run, async (request, call) => {
    const environment = workspace.parts?.environment;
    if (!environment) {
      throw new Refused('not-connected', 'Nothing is connected to this workspace to start it on.');
    }
    const project = await opened(request, call);
    const message = await environment.run(project.disk, request.itemId, request.scope);
    await workspace.opened.tellStatus(project, call);
    return { message };
  });
}
