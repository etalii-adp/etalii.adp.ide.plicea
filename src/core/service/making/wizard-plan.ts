/* What the New Project wizard makes of its answers, the same for every backend: the recipes a person kept become the
   hierarchy of the project. Each recipe puts its elements in an area, and a group two recipes share is made once.
   Nothing in such a project is written yet, but a brief of what the wizard was told and what a tool starts a new item
   with. Nothing here keeps or writes a project: a backend makes its own of the plan. */
import { Refused } from '../../storage/backend';
import type { ProjectWizard, Recipe, RecipeElement, SolutionSize } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { answersOf, fits, projectNameOf, projectNameRefusal } from '../../storage/rules/names-and-paths';
import { markdownText } from '../../storage/text';
import { begunAs, keptStarterOf } from './starters';
import { briefKind, defaultAccepts } from '../catalogue/kinds';
import { startOf, startPlace } from '../catalogue/wizard';
import { AREA, GROUP, SOLUTION } from '../../loader/system';
import { log } from '../../log';

/* an element of a project that is to be made */
export interface Planned {
  /* the place it has among all of them, in the order they were made */
  order: number;
  name: string;
  /* its kind, by name */
  kind: string;
  icon: string;
  /* its name on disk, where that is not made from its name */
  file: string;
  /* the kinds it takes, by name */
  accepts: string[];
  /* true for one that holds items */
  level: boolean;
  /* the text its tool reads, where it starts with one */
  document?: string;
  /* the tools that are added to it, by their types without a version */
  tools?: readonly string[];
  /* what its builds leave behind in it, as git's patterns */
  ignores?: readonly string[];
  /* false for the brief, which is written already */
  fresh: boolean;
  children: Planned[];
}
export interface Plan {
  /* none for a project with nothing in it */
  size: SolutionSize | undefined;
  recipes: Recipe[];
  root: Planned;
  /* every element, the root first, in the order they were made */
  all: Planned[];
  /* the document that says what the wizard was told */
  /* none where no tool of the build is the one a brief is of */
  brief: Planned | undefined;
  /* what the list of projects says of it */
  about: string;
}

/* the name a project is given, as it is kept; refused where it is none */
export function projectName(given: string): string {
  const refusal = projectNameRefusal(given);
  if (refusal) {
    throw new Refused('invalid', refusal);
  }
  return projectNameOf(given);
}

/* what is started before the rest, by its area: a service asks its database, and a client asks the service */
const FIRST: readonly string[] = ['Data', 'Messaging', 'Services'];
/* the places of the documents that say how a part of the project is started, the first to start first */
function guidesIn(root: Planned): string[] {
  const within = (planned: Planned, path: readonly string[]): string[] =>
    planned.children.flatMap(child =>
      child.file === 'README.md' ? [path.join(' › ')] : within(child, [...path, child.name]),
    );
  const areas = [
    ...FIRST.flatMap(name => root.children.filter(area => area.name === name)),
    ...root.children.filter(area => !FIRST.includes(area.name)),
  ];
  return areas.flatMap(area => within(area, [area.name]));
}

/* kindOf gives what a kind takes, by its name, and nothing for a kind the backend does not have: an element of such a
   kind is not made, nor what the recipe puts in it. */
export function planOf(
  wizard: ProjectWizard,
  kindOf: (name: string) => { readonly name: string; readonly takes: readonly string[] } | undefined,
  name: string,
  request: {
    readonly sizeId: string;
    readonly optionIds: readonly string[];
    readonly recipeIds: readonly string[];
    readonly exampleId?: string;
    readonly empty?: boolean;
  },
): Plan {
  /* a project with nothing in it is the solution alone: the wizard was told nothing, so there is no brief of it */
  if (request.empty) {
    if (request.sizeId || request.optionIds.length || request.recipeIds.length || request.exampleId) {
      throw new Refused('invalid', 'An empty project is of no kind, and has no choices, recipes or example.');
    }
    const root: Planned = {
      order: 0,
      name,
      kind: SOLUTION,
      icon: '',
      file: '',
      accepts: [AREA, ...defaultAccepts()],
      level: true,
      fresh: false,
      children: [],
    };
    return { size: undefined, recipes: [], root, all: [root], brief: undefined, about: 'Empty project' };
  }
  const size = wizard.sizes.find(size => size.id === request.sizeId);
  const chosen = new Set(request.optionIds);
  /* A project that is no software has no size (etalii.adp spec 127): it is made of the tools that were kept, each
     by its option. One with neither a size nor a choice is of nothing, and a size that is not offered is none. */
  if (!size && request.sizeId) {
    throw new Refused('invalid', 'Choose what kind of solution it is.');
  }
  if (!size && !chosen.size) {
    throw new Refused('invalid', 'Choose what the project is for.');
  }
  /* only what is offered for the answers is made, in the order the wizard lists it */
  const recipes = wizard.recipes.filter(
    recipe => fits(recipe, size?.id ?? '', chosen) && request.recipeIds.includes(recipe.id),
  );
  /* the fields of the tools that were kept, as the wizard calls them, for what is said of the project */
  const kept = wizard.tools.filter(tool => recipes.some(recipe => recipe.id === tool.recipe));
  const fields = wizard.fields.filter(field => kept.some(tool => tool.field === field.id)).map(field => field.label);
  const started = size
    ? `${/^[aeiou]/i.test(size.label) ? 'an' : 'a'} ${size.label.toLowerCase()}`
    : `a project for ${fields.length ? fields.join(', ').toLowerCase() : 'what is yet to be chosen'}`;

  const all: Planned[] = [];
  const make = (
    parent: Planned | null,
    init: { name: string; kind: string; icon?: string; file?: string; accepts?: readonly string[]; level?: boolean },
  ): Planned => {
    let unique = init.name;
    let next = 2;
    while (parent?.children.some(sibling => sibling.name.toLowerCase() === unique.toLowerCase())) {
      unique = `${init.name} ${next++}`;
    }
    const made: Planned = {
      order: all.length,
      name: unique,
      kind: init.kind,
      icon: init.icon ?? '',
      file: init.file ?? '',
      accepts: [...(init.accepts ?? [])],
      level: !!init.level,
      fresh: !init.level,
      children: [],
    };
    all.push(made);
    parent?.children.push(made);
    return made;
  };
  const put = (parent: Planned, element: RecipeElement, at: string): void => {
    const place = startPlace(at, element.name);
    const kind = kindOf(element.kind);
    /* a recipe that asks for a kind whose tool is not in the build leaves it out, and says so (spec 110, FR-009) */
    if (!kind) {
      log.warn(
        'wizard/plan',
        `A recipe asks for ${element.kind}, whose tool is not here: "${element.name}" is left out`,
      );
      return;
    }
    const accepts = element.accepts.length ? element.accepts : kind.takes;
    const level = accepts.length > 0 || element.children.length > 0;
    /* a group that is there already takes what this recipe brings for it */
    const same =
      element.kind === GROUP
        ? parent.children.find(sibling => sibling.kind === GROUP && sibling.name === element.name)
        : undefined;
    const made =
      same ??
      make(parent, { name: element.name, kind: element.kind, icon: element.icon, file: element.file, accepts, level });
    if (same) {
      made.accepts = [...new Set([...made.accepts, ...accepts])];
    }
    /* it starts with what its recipe says, and else with what its tool starts a new item with, as one that is added in
       the Explorer does */
    const start = same ? undefined : startOf(place, chosen);
    if (start?.tools.length) {
      made.tools = start.tools;
    }
    if (start?.ignores.length) {
      made.ignores = start.ignores;
    }
    const begun = start?.text === undefined ? undefined : begunAs(kind.name, made.name, start.text);
    const starter = same ? undefined : (begun ?? keptStarterOf(kind.name, made.name));
    if (starter !== undefined) {
      made.document = starter;
    }
    for (const child of element.children) {
      put(made, child, place);
    }
  };

  const root = make(null, { name, kind: SOLUTION, accepts: [AREA, ...defaultAccepts()], level: true });
  for (const area of wizard.areas) {
    const mine = recipes.filter(recipe => recipe.area === area.name);
    if (!mine.length) {
      continue;
    }
    const level = make(root, { name: area.name, kind: AREA, icon: area.icon, accepts: area.accepts, level: true });
    for (const recipe of mine) {
      for (const element of recipe.elements) {
        put(level, element, recipe.id);
      }
    }
  }

  /* what the wizard was told, as the first document of the project */
  const brief = briefKind() ? make(root, { name: wizard.brief, kind: briefKind() }) : undefined;
  const answers = answersOf(wizard.questions, chosen);
  if (brief) {
    brief.fresh = false;
  }
  if (brief) {
    const guides = guidesIn(root);
    brief.document = [
      `# ${markdownText(name)}`,
      `${markdownText(name)} was started as ${markdownText(started)}.${size ? ` ${markdownText(size.about)}` : ''}`,
      ...(guides.length
        ? [
            '## Start it',
            'Everything in it runs as it is. Each part has a README that says how; take them in this order:',
            guides.map((guide, at) => `${at + 1}. ${markdownText(guide)}`).join('\n'),
          ]
        : []),
      ...(answers.length
        ? [
            '## What it is built with',
            answers
              .map(([title, labels]) => `- **${markdownText(title)}**: ${markdownText(labels.join(', '))}`)
              .join('\n'),
          ]
        : []),
      ...(recipes.length
        ? [
            '## The recipes it started from',
            'Each recipe put its elements in the hierarchy. They are yours to compose from here: rename them, move them, and add what is missing with New in the Explorer.',
            recipes
              .map(
                recipe =>
                  `- **${markdownText(recipe.name)}**, in ${markdownText(recipe.area)}. ${markdownText(recipe.about)}`,
              )
              .join('\n'),
          ]
        : ['No recipe was chosen, so the hierarchy starts empty. New, in the Explorer, adds the first area.']),
    ].join('\n\n');
  }

  const made = all.filter(one => one !== root && one.kind !== AREA).length - (brief ? 1 : 0);
  return {
    size,
    recipes,
    root,
    all,
    brief,
    about: `${size?.label ?? (fields.join(', ') || 'Project')} · ${made} ${made === 1 ? 'item' : 'items'} from ${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`,
  };
}
