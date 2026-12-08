/* The New Project wizard: what it asks, and making a project of the answers (wizard-plan.ts), kept as the storage in
   the page keeps a project. A project can be made as a copy of an example instead: then it is all the example is. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../../storage/backend';
import { addressRefusal } from '../../../../storage/remotes';
import { CHANGES } from '../../../../storage/changes';
import {
  Catalogue,
  ProjectExampleSchema,
  type ProjectExample,
  type ProjectWizard,
} from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { GitRemoteSchema, RefKind } from '../../../../storage/gen/adp/storage/v1/git_pb';
import { KeptProjectSchema, type KeptProject } from '../../../../storage/gen/adp/storage/v1/kept_pb';
import {
  Projects,
  ProjectSchema,
  ProjectsSnapshotSchema,
  type Project,
} from '../../../../storage/gen/adp/storage/v1/projects_pb';
import { ItemSchema, type Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import { newGitHash, newShortGuid } from '../../../../storage/ids';
import { projectWizard } from '../catalogue';
import type { Call, World } from '../../../common/core';
import type { Example } from './seed';
import { planOf, projectName, type Planned } from '../../../common/wizard-plan';
import { slug } from '../../../../storage/rules';
import { BADGE_COLOURS, initialsOf } from '../../../../storage/text';

/* tells every page that the list of projects changed */
export function tellProjects(world: World, call: Call): void {
  world.projects.revision++;
  world.server.emit('Projects', '', world.projects.revision, call, ProjectsSnapshotSchema, world.projects);
}

/* what the wizard shows of an example, here and in a real workspace */
export const exampleInfo = (example: Example): ProjectExample =>
  create(ProjectExampleSchema, {
    id: example.id,
    name: example.name,
    about: example.about,
    icon: example.icon,
    parts: example.parts,
    branch: example.opened().git?.roots?.[0]?.branch ?? '',
    summary: example.summary,
  });

export function serveCreate(world: World): void {
  const { server } = world;
  let wizard: ProjectWizard | null = null;
  /* what the wizard asks, with the examples the seed has to make a copy of */
  const asked = (): ProjectWizard => {
    if (!wizard) {
      wizard = projectWizard();
      wizard.examples.push(...world.seed.examples.map(exampleInfo));
    }
    return wizard;
  };
  /* how the list of projects shows a project that is made here */
  const listed = (name: string, path: string, branch: string, about: string, workspaceId = ''): Project => {
    /* where no path is named it is a folder in the workspace that was chosen, or the person's first */
    const workspaces = world.projects.workspaces;
    const into = workspaceId ? workspaces.find(one => one.id === workspaceId) : workspaces[0];
    if (workspaceId && !into) throw new Refused('unknown', 'That workspace is not one of yours.');
    const at = path.trim() || (into?.folder ?? '~/git') + '/' + slug(name);
    const held = workspaces.find(
      one => at.startsWith(one.folder + '/') && !at.slice(one.folder.length + 1).includes('/'),
    );
    return create(ProjectSchema, {
      id: newShortGuid(),
      name,
      initials: initialsOf(name),
      colour: BADGE_COLOURS[world.projects.projects.length % BADGE_COLOURS.length],
      path: at,
      branch,
      opened: 'Just now',
      about,
      workspaceId: (path.trim() ? held : into)?.id ?? '',
    });
  };
  /* lists a project that was made and opens it */
  const adopt = (kept: KeptProject, call: Call): { project: Project } => {
    const about = kept.made!;
    world.adoptMade(kept);
    world.projects.lastOpenedId = about.id;
    world.server.changed.add(about.id);
    tellProjects(world, call);
    return { project: about };
  };
  /* A copy of an example: everything the example opens with, under the name and at the place the copy was given. Its
     items keep the ids they have in the example, so what the example says of an item it says of the copy's as well. */
  const copyOf = (
    example: Example,
    name: string,
    path: string,
    call: Call,
    workspaceId: string,
    remote: string,
  ): { project: Project } => {
    const kept = create(KeptProjectSchema, example.opened());
    /* a copy is a repository of its own: it goes where the person said, or nowhere yet */
    const own = kept.git?.roots[0];
    if (own) own.remotes = remote ? [create(GitRemoteSchema, { name: 'origin', address: remote })] : [];
    const about = listed(name, path, kept.git?.roots[0]?.branch ?? 'main', example.summary, workspaceId);
    const root = kept.solution!.items.find(item => item.id === kept.solution!.rootId);
    if (root) root.name = name;
    kept.solution!.path = about.path.split('/').pop() || slug(name);
    kept.seed = world.seed.version;
    kept.made = about;
    kept.example = example.id;
    return adopt(kept, call);
  };

  server.on(Catalogue.method.readProjectWizard, () => asked());

  /* a project the page makes is a repository of its own, in no other (spec 106, FR-003) */
  server.on(Projects.method.readRepositoryAt, () => ({}));
  server.on(Projects.method.readWorkspaceLoss, () => ({}));

  server.on(Projects.method.create, (request, call) => {
    const name = projectName(request.name);
    /* where its repository goes, checked before anything is made (spec 106, FR-006) */
    const remote = request.remote.trim();
    const refusal = remote ? addressRefusal(remote) : '';
    if (refusal) throw new Refused('invalid', refusal);
    const wizard = asked();
    if (world.projects.projects.some(project => project.name.toLowerCase() === name.toLowerCase()))
      throw new Refused('taken', `There is already a project called "${name}".`);
    if (request.exampleId) {
      const example = world.seed.examples.find(example => example.id === request.exampleId);
      if (!example) throw new Refused('invalid', 'That example is not here.');
      return copyOf(example, name, request.path, call, request.workspaceId, remote);
    }
    /* the hierarchy the recipes make, as the items of a project: each under the one that holds it */
    const plan = planOf(wizard, kind => world.kinds.get(kind), name, request);
    const { recipes } = plan;
    const items: Item[] = [];
    const documents: { itemId: string; revision: number; text: string }[] = [];
    const itemOf = new Map<Planned, Item>();
    const parentOf = new Map<Planned, Planned>();
    for (const planned of plan.all) for (const child of planned.children) parentOf.set(child, planned);
    /* in the order they were made, which is not the order of the hierarchy where two recipes share a group */
    for (const planned of plan.all) {
      const parent = parentOf.get(planned);
      const item = create(ItemSchema, {
        id: newShortGuid(),
        parentId: parent ? itemOf.get(parent)!.id : '',
        name: planned.name,
        kind: planned.kind,
        icon: planned.icon,
        file: planned.file,
        accepts: planned.accepts,
        container: planned.level,
        fresh: planned.fresh,
      });
      itemOf.set(planned, item);
      items.push(item);
      if (planned.document !== undefined) documents.push({ itemId: item.id, revision: 1, text: planned.document });
    }
    for (const planned of plan.all)
      itemOf.get(planned)!.children = planned.children.map(child => itemOf.get(child)!.id);
    const root = itemOf.get(plan.root)!;
    const brief = itemOf.get(plan.brief)!;

    const user = world.seed.user.name || 'You';
    const first = newGitHash();
    const about = listed(name, request.path, request.branch.trim() || 'main', plan.about, request.workspaceId);
    const levels = plan.root.children.filter(planned => planned.level).map(planned => itemOf.get(planned)!);
    return adopt(
      create(KeptProjectSchema, {
        seed: world.seed.version,
        made: about,
        solution: { revision: 1, rootId: root.id, path: about.path.split('/').pop() || slug(name), items },
        levels: { revision: 1 },
        git: {
          revision: 1,
          people: [user],
          changelists: [{ ...CHANGES, active: true }],
          roots: [
            {
              branch: about.branch,
              /* a new repository's branch follows nothing until it is first pushed, as git has it */
              upstream: '',
              fetched: 'Never fetched',
              remotes: remote ? [{ name: 'origin', address: remote }] : [],
              refs: [{ name: about.branch, label: about.branch, kind: RefKind.LOCAL, hash: first }],
            },
          ],
        },
        log: [
          {
            hash: first,
            message: `Start ${name} from ${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`,
            author: user,
            at: new Date().toISOString(),
          },
        ],
        status: { revision: 1 },
        workbench: {
          selectedId: root.id,
          documentId: root.id,
          tabIds: [root.id, brief.id],
          expandedIds: [root.id, ...levels.map(level => level.id)],
        },
        contentRevision: 1,
        documents,
      }),
      call,
    );
  });
}
