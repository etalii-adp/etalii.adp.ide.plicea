/* The New Project wizard: what it asks, and making a project of the answers. The recipes a person kept become the
   hierarchy of the project: each puts its elements in an area, and a group two recipes share is made once. Nothing in
   such a project is written yet, but a brief of what the wizard was told and what a tool starts a new item with. A
   project can be made as a copy of an example instead: then it is all the example is. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../backend';
import type { TextDocument } from '../../../documents';
import {
  Catalogue,
  ProjectExampleSchema,
  type ProjectWizard,
  type RecipeElement,
} from '../../../gen/adp/storage/v1/catalogue_pb';
import { RefKind } from '../../../gen/adp/storage/v1/git_pb';
import { KeptProjectSchema, type KeptProject } from '../../../gen/adp/storage/v1/kept_pb';
import { Projects, ProjectSchema, ProjectsSnapshotSchema, type Project } from '../../../gen/adp/storage/v1/projects_pb';
import { ItemSchema, type Item } from '../../../gen/adp/storage/v1/solution_pb';
import { newGitHash, newShortGuid } from '../../../ids';
import { projectWizard } from '../catalogue';
import type { Call, World } from './core';
import type { Example } from './seed';
import { starterOf } from './starters';
import { answersOf, fits, slug } from '../../../rules';
import { escapeHtml } from '../../../text';

/* the colours a new project's badge gets, by turns */
const COLOURS = ['teal', 'orange', 'purple', 'green', 'blue', 'red'];

/* two letters for a badge: the first letters of the first two words, or of the one word */
const initialsOf = (name: string): string => {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return ((words.length > 1 ? words[0][0] + words[1][0] : words[0]?.slice(0, 2)) ?? 'P').toUpperCase();
};

/* tells every page that the list of projects changed */
export function tellProjects(world: World, call: Call): void {
  world.projects.revision++;
  world.server.emit('Projects', '', world.projects.revision, call, ProjectsSnapshotSchema, world.projects);
}

export function serveCreate(world: World): void {
  const { server } = world;
  let wizard: ProjectWizard | null = null;
  /* what the wizard asks, with the examples the seed has to make a copy of */
  const asked = (): ProjectWizard => {
    if (!wizard) {
      wizard = projectWizard();
      for (const example of world.seed.examples)
        wizard.examples.push(
          create(ProjectExampleSchema, {
            id: example.id,
            name: example.name,
            about: example.about,
            icon: example.icon,
            parts: example.parts,
            branch: example.opened().git?.branch ?? '',
            summary: example.summary,
          }),
        );
    }
    return wizard;
  };
  /* how the list of projects shows a project that is made here */
  const listed = (name: string, path: string, branch: string, about: string): Project =>
    create(ProjectSchema, {
      id: newShortGuid(),
      name,
      initials: initialsOf(name),
      colour: COLOURS[world.projects.projects.length % COLOURS.length],
      path: path.trim() || '~/git/' + slug(name),
      branch,
      opened: 'Just now',
      about,
    });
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
  const copyOf = (example: Example, name: string, path: string, call: Call): { project: Project } => {
    const kept = create(KeptProjectSchema, example.opened());
    const about = listed(name, path, kept.git?.branch ?? 'main', example.summary);
    const root = kept.solution!.items.find(item => item.id === kept.solution!.rootId);
    if (root) root.name = name;
    kept.solution!.path = about.path.split('/').pop() || slug(name);
    kept.seed = world.seed.version;
    kept.made = about;
    kept.example = example.id;
    return adopt(kept, call);
  };

  server.on(Catalogue.method.readProjectWizard, () => asked());

  server.on(Projects.method.create, (request, call) => {
    const name = request.name.trim().replace(/\s+/g, ' ');
    const wizard = asked();
    const size = wizard.sizes.find(size => size.id === request.sizeId);
    const chosen = new Set(request.optionIds);
    if (!name) throw new Refused('invalid', 'A project needs a name.');
    if (/[\\/:*?"<>|]/.test(name)) throw new Refused('invalid', 'A name cannot contain \\ / : * ? " < > |');
    if (world.projects.projects.some(project => project.name.toLowerCase() === name.toLowerCase()))
      throw new Refused('taken', `There is already a project called "${name}".`);
    if (request.exampleId) {
      const example = world.seed.examples.find(example => example.id === request.exampleId);
      if (!example) throw new Refused('invalid', 'That example is not here.');
      return copyOf(example, name, request.path, call);
    }
    if (!size) throw new Refused('invalid', 'Choose what kind of solution it is.');
    /* only what is offered for the answers is made, in the order the wizard lists it */
    const recipes = wizard.recipes.filter(
      recipe => fits(recipe, size.id, chosen) && request.recipeIds.includes(recipe.id),
    );

    const items: Item[] = [];
    const documents: { itemId: string; revision: number; text: string }[] = [];
    const byId = new Map<string, Item>();
    const children = (item: Item): Item[] => item.children.map(id => byId.get(id)!);
    const make = (
      parent: Item | null,
      init: { name: string; kind: string; icon?: string; file?: string; accepts?: string[]; container?: boolean },
    ): Item => {
      let unique = init.name;
      let next = 2;
      while (parent && children(parent).some(sibling => sibling.name.toLowerCase() === unique.toLowerCase()))
        unique = `${init.name} ${next++}`;
      const item = create(ItemSchema, {
        id: newShortGuid(),
        parentId: parent?.id ?? '',
        ...init,
        name: unique,
        fresh: !init.container,
      });
      items.push(item);
      byId.set(item.id, item);
      parent?.children.push(item.id);
      return item;
    };
    const put = (parent: Item, element: RecipeElement): void => {
      const kind = world.kinds.get(element.kind);
      if (!kind) return;
      const accepts = element.accepts.length ? element.accepts : kind.takes;
      const level = accepts.length > 0 || element.children.length > 0;
      /* a group that is there already takes what this recipe brings for it */
      const same =
        element.kind === 'group'
          ? children(parent).find(sibling => sibling.kind === 'group' && sibling.name === element.name)
          : undefined;
      const item =
        same ??
        make(parent, {
          name: element.name,
          kind: element.kind,
          icon: element.icon,
          file: element.file,
          accepts: [...accepts],
          container: level,
        });
      if (same) item.accepts = [...new Set([...item.accepts, ...accepts])];
      /* it starts with what its tool starts a new item with, as one that is added in the Explorer does */
      const starter = same ? undefined : starterOf(kind.tool, item.name);
      if (starter !== undefined) documents.push({ itemId: item.id, revision: 1, text: starter });
      for (const child of element.children) put(item, child);
    };

    const root = make(null, { name, kind: 'solution', accepts: ['area', 'group', 'doc'], container: true });
    for (const area of wizard.areas) {
      const mine = recipes.filter(recipe => recipe.area === area.name);
      if (!mine.length) continue;
      const level = make(root, {
        name: area.name,
        kind: 'area',
        icon: area.icon,
        accepts: [...area.accepts],
        container: true,
      });
      for (const recipe of mine) for (const element of recipe.elements) put(level, element);
    }

    /* what the wizard was told, as the first document of the project */
    const brief = make(root, { name: wizard.brief, kind: 'doc' });
    brief.fresh = false;
    const answers = answersOf(wizard.questions, chosen);
    documents.push({
      itemId: brief.id,
      revision: 1,
      text: JSON.stringify({
        html:
          `<h1>${escapeHtml(name)}</h1><p>${escapeHtml(name)} was started as ${/^[aeiou]/i.test(size.label) ? 'an' : 'a'} ${escapeHtml(size.label.toLowerCase())}. ${escapeHtml(size.about)}</p>` +
          (answers.length
            ? `<h2>What it is built with</h2><ul>${answers.map(([title, labels]) => `<li><strong>${escapeHtml(title)}</strong>: ${escapeHtml(labels.join(', '))}</li>`).join('')}</ul>`
            : '') +
          (recipes.length
            ? `<h2>The recipes it started from</h2><p>Each recipe put its elements in the hierarchy. They are yours to compose from here: rename them, move them, and add what is missing with New in the Explorer.</p><ul>${recipes.map(recipe => `<li><strong>${escapeHtml(recipe.name)}</strong>, in ${escapeHtml(recipe.area)}. ${escapeHtml(recipe.about)}</li>`).join('')}</ul>`
            : '<p>No recipe was chosen, so the hierarchy starts empty. New, in the Explorer, adds the first area.</p>'),
      } satisfies TextDocument),
    });

    const made = items.filter(item => item.parentId && item.kind !== 'area').length - 1;
    const user = world.seed.user.name || 'You';
    const first = newGitHash();
    const about = listed(
      name,
      request.path,
      request.branch.trim() || 'main',
      `${size.label} · ${made} ${made === 1 ? 'item' : 'items'} from ${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`,
    );
    const levels = children(root).filter(item => item.container);
    return adopt(
      create(KeptProjectSchema, {
        seed: world.seed.version,
        made: about,
        solution: { revision: 1, rootId: root.id, path: about.path.split('/').pop() || slug(name), items },
        levels: { revision: 1 },
        git: {
          revision: 1,
          branch: about.branch,
          upstream: 'origin/' + about.branch,
          fetched: 'Never fetched',
          people: [user],
          refs: [{ name: about.branch, label: about.branch, kind: RefKind.LOCAL, hash: first }],
          commits: [
            {
              hash: first,
              message: `Start ${name} from ${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`,
              author: user,
              when: 'Just now',
            },
          ],
        },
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
