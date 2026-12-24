/* The events of GitHub that start a workflow, as "Events that trigger workflows" and the workflow syntax list them
   (https://docs.github.com/actions/reference/workflows-and-actions/events-that-trigger-workflows): what each is called
   on the canvas, and which filters it takes. The first of them are what the Toolbox offers. */
export interface EventKind {
  readonly id: string;
  readonly label: string;
  /* the filters it takes, by their keys */
  readonly filters: readonly string[];
  readonly about: string;
}

const REFS = ['branches', 'branches-ignore', 'paths', 'paths-ignore'];
const event = (id: string, label: string, about: string, filters: readonly string[] = ['types']): EventKind => ({
  id,
  label,
  about,
  filters,
});

/* the events people start most workflows by, which the Toolbox offers */
export const COMMON: readonly EventKind[] = [
  event('push', 'Push', 'When commits or tags are pushed', [...REFS, 'tags', 'tags-ignore']),
  event('pull_request', 'Pull Request', 'When a pull request is opened or changes', ['types', ...REFS]),
  event('merge_group', 'Merge Queue', 'When the merge queue tests a change', ['types', 'branches']),
  event('workflow_dispatch', 'Started by Hand', 'When a person starts it on GitHub', ['inputs']),
  event('schedule', 'Schedule', 'At times of the day or week', ['cron']),
  event('release', 'Release', 'When a release is made or changes'),
  event('workflow_call', 'Called by a Workflow', 'When another workflow calls it', ['inputs', 'secrets', 'outputs']),
  event('workflow_run', 'After a Workflow', 'When another workflow starts or ends', [
    'workflows',
    'types',
    'branches',
    'branches-ignore',
  ]),
];

const OTHERS: readonly EventKind[] = [
  event('branch_protection_rule', 'Branch Protection Rule', 'When a branch protection rule changes'),
  event('check_run', 'Check Run', 'When a check runs'),
  event('check_suite', 'Check Suite', 'When a suite of checks completes'),
  event('create', 'Branch or Tag Made', 'When a branch or tag is made', []),
  event('delete', 'Branch or Tag Deleted', 'When a branch or tag is deleted', []),
  event('deployment', 'Deployment', 'When a deployment is made', []),
  event('deployment_status', 'Deployment Status', 'When a deployment gets a status', []),
  event('discussion', 'Discussion', 'When a discussion changes'),
  event('discussion_comment', 'Discussion Comment', 'When a comment on a discussion changes'),
  event('fork', 'Fork', 'When the repository is forked', []),
  event('gollum', 'Wiki Page', 'When a page of the wiki changes', []),
  event('image_version', 'Runner Image Version', 'When a runner image gets a version', ['names', 'versions']),
  event('issue_comment', 'Issue Comment', 'When a comment on an issue or pull request changes'),
  event('issues', 'Issue', 'When an issue changes'),
  event('label', 'Label', 'When a label changes'),
  event('milestone', 'Milestone', 'When a milestone changes'),
  event('page_build', 'Pages Build', 'When GitHub Pages is built', []),
  event('project', 'Project', 'When a classic project changes'),
  event('project_card', 'Project Card', 'When a card of a classic project changes'),
  event('project_column', 'Project Column', 'When a column of a classic project changes'),
  event('public', 'Made Public', 'When the repository becomes public', []),
  event('pull_request_review', 'Pull Request Review', 'When a review changes'),
  event('pull_request_review_comment', 'Review Comment', 'When a comment on a review changes'),
  event('pull_request_target', 'Pull Request, on Its Target', 'A pull request, run in the context of its target', [
    'types',
    ...REFS,
  ]),
  event('registry_package', 'Package', 'When a package is published or updated'),
  event('repository_dispatch', 'Repository Dispatch', 'When a program asks for it through the API'),
  event('status', 'Commit Status', 'When a commit gets a status', []),
  event('watch', 'Star', 'When the repository is starred'),
];

export const EVENTS: readonly EventKind[] = [...COMMON, ...OTHERS];
export const EVENT_IDS: readonly string[] = EVENTS.map(one => one.id);
const byId = new Map(EVENTS.map(one => [one.id, one]));
export const eventOf = (id: string): EventKind | undefined => byId.get(id);
/* what an event is called: its name where it is one of GitHub's, and its id otherwise */
export const eventLabel = (id: string): string => byId.get(id)?.label ?? id;
