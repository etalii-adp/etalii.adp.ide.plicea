/* The New Project wizard. It asks what is being built, from a console application up to a solution on a platform as a
   service, what it is built with, and what it needs beside its code. The answers bring recipes: sets of elements that
   belong together. The recipes a person keeps become the hierarchy of the new project, which is composed further in the
   IDE. In place of all that a project can be made as a copy of an example: then the wizard goes from its first step to
   its last. The wizard is a page of its own, between the projects and the IDE: Cancel and Escape go back to the
   projects, and a project that is made opens in the IDE. */
import '../common/symbols-given';
import { Fragment, h, type ComponentChild } from 'preact';
import { startStored } from '../common/away';
import { $, $$, $maybe, draw } from '../common/dom';
import { addIcons } from '../common/symbols';
import { go, pageReady } from '../common/nav';
import { startPage } from '../common/page';
import { reason } from '../common/reason';
import { visit, type RecipeElementInfo, type RecipeInfo } from '../../storage';
import { connect, visitsClone } from '../common/connect';
import { answersOf, folderIn } from '../../storage/rules';
import { plural } from '../../storage/text';
import { RemoteSetup } from '../common/tool/shared/repository';
import { KeptRemotes, Repository } from '../common/tool/shared/repository.tsx';
import { Examples, Naming, NoRecipes, Questions, Recipes, Sizes, Wizard } from './wizard.tsx';
import type { Level } from './wizard-shared';
import { AREA, GROUP, SOLUTION } from '../../loader/system';
import { log } from '../../log';
import { present } from '../../platform/present';

const STEPS = [
  {
    id: 'size',
    label: 'Solution',
    title: 'What are you building?',
    about: 'From one application to a whole solution on a platform. It decides what the next steps ask.',
  },
  {
    id: 'technology',
    label: 'Technology',
    title: 'What is it built with?',
    about: 'Choose everything that applies. Each choice brings recipes for the hierarchy.',
  },
  {
    id: 'delivery',
    label: 'Delivery and quality',
    title: 'What does it need beside its code?',
    about: 'Choose everything that applies.',
  },
  {
    id: 'recipes',
    label: 'Recipes',
    title: 'Which recipes does it start from?',
    about:
      'A recipe is a set of elements that belong together. The ones you keep become the hierarchy, where you compose them further.',
  },
  { id: 'name', label: 'Name and location', title: 'What is it called?', about: 'Every project is a git repository.' },
  {
    id: 'repository',
    label: 'Repository',
    title: 'Where does its repository go?',
    about:
      'A remote keeps the commits somewhere else than here. Its address is set as origin; nothing is sent until you push.',
  },
] as const;
type StepId = (typeof STEPS)[number]['id'];

/* the path a project gets when none is given: the storage makes the same of the name */
const folderOf = (name: string, workspace = '~/git'): string =>
  folderIn(
    workspace,
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project',
  );

/* how long one step takes to turn into another, and at what pace; nothing turns for who asked for less motion */
const TURN: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(.3,0,.2,1)' };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Starts the wizard. What it asks is read from the storage. */
async function start(): Promise<void> {
  startPage();
  const storage = await connect();
  const { catalogue, projects } = storage;
  await Promise.all([catalogue.load(), projects.load(), catalogue.loadWizard(), catalogue.loadIcons()]);
  addIcons(catalogue.icons.drawings);
  const stage = $('#wz-stage');

  let step = 0;
  let reached = 0;
  let sizeId = '';
  /* the example the project is made as a copy of, in place of a kind of solution */
  let exampleId = '';
  /* the name the wizard gave the project itself, after an example; a name a person typed is not replaced */
  let suggested = '';
  let busy = false;
  let refused = '';
  let name = '';
  let path = '';
  /* the workspace it is made in where no location is typed: the person's first until another is chosen */
  let into = projects.makesIn[0]?.id ?? '';
  let branch = 'main';
  /* where the repository goes (spec 106) */
  const setup = new RemoteSetup(catalogue.hosting, () => name, 'none', visitsClone);
  /* the repository the project is made in where it is one already, and its remotes (spec 106, FR-003), for the name,
     the path and the workspace it was asked for */
  let existing: { folder: string; remotes: Array<{ name: string; address: string }> } | null = null;
  let existingFor = '';
  const keeps = (): boolean => !!existing?.remotes.length;
  function askExisting(): void {
    const key = [name.trim(), path.trim(), into].join('\n');
    if (key === existingFor) {
      return;
    }
    existingFor = key;
    existing = null;
    void projects.repositoryAt(name.trim(), path.trim(), into).then(at => {
      if (existingFor !== key) {
        return;
      }
      existing = at;
      if (STEPS[step].id === 'repository') {
        render(false);
      }
    });
  }
  const options = new Set<string>();
  /* every recipe that is offered is kept, but the ones that were put aside */
  const aside = new Set<string>();

  const size = () => catalogue.sizes.find(size => size.id === sizeId);
  const example = () => catalogue.examples.find(example => example.id === exampleId);
  const LAST = STEPS.length - 1;
  const NAMING = STEPS.findIndex(one => one.id === 'name');
  /* the address the repository goes to, or nothing for "Not now" */
  const remote = (): string => (keeps() ? '' : setup.address());
  /* a name no project has yet: the one that is wanted, or that with a number after it */
  const free = (wanted: string): string => {
    const taken = new Set(projects.list.map(project => project.name.toLowerCase()));
    let name = wanted;
    for (let next = 2; taken.has(name.toLowerCase()); next++) {
      name = `${wanted} ${next}`;
    }
    return name;
  };
  const offered = (): readonly RecipeInfo[] => (sizeId ? catalogue.recipesFor(sizeId, options) : []);
  const kept = (): RecipeInfo[] => offered().filter(recipe => !aside.has(recipe.id));

  /* the hierarchy the recipes that are kept make: an area for each that has something, and a group two recipes share
     once */
  function hierarchy(): Level[] {
    const mine = kept();
    const areas: Level[] = [];
    const put = (parent: Level, element: RecipeElementInfo): void => {
      const kind = catalogue.kinds[element.kind];
      /* a recipe that asks for a kind whose tool is not in the build leaves it out, and says so (spec 110, FR-009) */
      if (!kind) {
        log.warn('wizard', `A recipe asks for ${element.kind}, whose tool is not here: "${element.name}" is left out`);
        return;
      }
      let level =
        element.kind === GROUP
          ? parent.children.find(child => child.kind === GROUP && child.name === element.name)
          : undefined;
      if (!level) {
        let unique = element.name;
        let next = 2;
        while (parent.children.some(child => child.name.toLowerCase() === unique.toLowerCase())) {
          unique = `${element.name} ${next++}`;
        }
        level = {
          name: unique,
          kind: element.kind,
          icon: element.icon || kind.icon,
          colour: kind.colour,
          children: [],
        };
        parent.children.push(level);
      }
      for (const child of element.children) {
        put(level, child);
      }
    };
    for (const area of catalogue.areas) {
      const recipes = mine.filter(recipe => recipe.area === area.name);
      if (!recipes.length) {
        continue;
      }
      const level: Level = {
        name: area.name,
        kind: AREA,
        icon: area.icon || catalogue.kind(AREA).icon,
        colour: catalogue.kind(AREA).colour,
        children: [],
      };
      for (const picked of recipes) {
        for (const element of picked.elements) {
          put(level, element);
        }
      }
      areas.push(level);
    }
    return areas;
  }
  const countOf = (list: readonly Level[]): number =>
    list.reduce((count, level) => count + 1 + countOf(level.children), 0);
  /* what the project will say of itself in the list */
  const summary = (): string => {
    const chosen = size();
    return chosen
      ? `${chosen.label} · ${plural(
          hierarchy().reduce((count, level) => count + countOf(level.children), 0),
          'item',
        )} from ${plural(kept().length, 'recipe')}`
      : '';
  };

  /* What a step asks. Each step is a piece of the page of its own (its key), so a step never takes over the fields or
     the focus of the one before it. */
  function body(id: StepId): ComponentChild {
    if (id === 'repository') {
      askExisting();
      if (existing && keeps()) {
        return h(KeptRemotes, { key: id, folder: existing.folder, remotes: existing.remotes });
      }
      return h(Repository, {
        key: id,
        setup,
        notNow: true,
        changed: idle((focus?: string) => {
          focus ? show(focus) : draw(stage, view());
        }),
      });
    }
    if (id === 'size') {
      return h(
        Fragment,
        { key: id },
        h(Sizes, { sizes: catalogue.sizes, sizeId, choose: pickSize, press: pressSize }),
        h(Examples, { examples: catalogue.examples, exampleId, choose: pickExample, press: pressExample }),
      );
    }
    if (id === 'technology' || id === 'delivery') {
      return h(Questions, {
        key: id,
        asked: catalogue.questionsFor(sizeId).filter(question => question.step === id),
        chosen: options,
        toggle: toggleOption,
      });
    }
    if (id === 'recipes') {
      const all = offered();
      const root = catalogue.kind(SOLUTION);
      const brief = catalogue.briefKind ? catalogue.kind(catalogue.briefKind) : undefined;
      if (!all.length) {
        return h(NoRecipes, { key: id });
      }
      return h(Recipes, {
        key: id,
        areas: catalogue.areas,
        offered: all,
        aside,
        kept: kept().length,
        tree: hierarchy(),
        name,
        root,
        brief: brief && { name: catalogue.brief, icon: brief.icon, colour: brief.colour },
        toggle: toggleRecipe,
        all: keepAll,
      });
    }
    const copied = example();
    return h(Naming, {
      key: id,
      name,
      path,
      branch: copied ? copied.branch : branch,
      fixed: !!copied,
      folder: folderOf(name, projects.makesIn.find(workspace => workspace.id === into)?.folder),
      workspaces: projects.makesIn,
      chosen: into,
      choose: id => {
        into = id;
        render(false);
      },
      refused,
      icon: copied ? copied.icon : present(size(), 'size()').icon,
      summary: copied ? `A copy of ${copied.name} · ${copied.summary}` : summary(),
      asked: copied ? [['It shows', copied.parts]] : answersOf(catalogue.questionsFor(sizeId), options),
      typed,
    });
  }

  /* the wizard as it is now */
  function view(): ComponentChild {
    const at = STEPS[step];
    return h(Wizard, {
      labels: STEPS.map(step => step.label),
      step,
      reached,
      sized: !!sizeId || !!exampleId,
      skipped: !!exampleId,
      title: at.title,
      about: at.about,
      at: at.id,
      body: body(at.id),
      note:
        at.id === 'size' || at.id === 'name' || at.id === 'repository'
          ? ''
          : at.id === 'recipes'
            ? summary()
            : (size()?.label ?? ''),
      busy,
      on: { close, back, step: goTo, next },
    });
  }

  /* the step that shows, to tell when another one does */
  let shows = 0;
  /* One step turns into another: what the step that is left asked stays as a picture that goes to the side it came
     from, while what the next one asks comes in from the other side, both fading all the way, in the same time and at
     the same pace. Going back turns the other way. */
  function turn(was: HTMLElement | null, by: number): void {
    const now = $maybe('.wz-page', stage);
    if (!was || !now) {
      return;
    }
    const far = by * 36;
    const rect = now.getBoundingClientRect();
    const within = present(now.parentElement, 'now.parentElement').getBoundingClientRect();
    was.classList.add('was');
    was.setAttribute('aria-hidden', 'true');
    for (const element of [was, ...$$('[id]', was)]) {
      element.removeAttribute('id');
    }
    Object.assign(was.style, {
      left: `${rect.left - within.left}px`,
      top: `${rect.top - within.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    present(now.parentElement, 'now.parentElement').append(was);
    const over = (): void => {
      was.parentNode?.removeChild(was);
    };
    was
      .animate(
        [
          { opacity: 1, transform: 'translateX(0px)' },
          { opacity: 0, transform: `translateX(${-far}px)` },
        ],
        TURN,
      )
      .finished.then(over, over);
    now.animate(
      [
        { opacity: 0, transform: `translateX(${far}px)` },
        { opacity: 1, transform: 'translateX(0px)' },
      ],
      TURN,
    );
  }
  function render(focus = true): void {
    const at = STEPS[step];
    reached = Math.max(reached, step);
    const scroll = $maybe('.wz-recs', stage)?.scrollTop ?? 0;
    /* a picture of the step that is left, taken while it still shows */
    const left = step === shows || still ? null : $maybe('.wz-page:not(.was)', stage);
    const was = left ? (left.cloneNode(true) as HTMLElement) : null;
    draw(stage, view());
    turn(was, step > shows ? 1 : -1);
    shows = step;
    const list = $maybe('.wz-recs', stage);
    if (list) {
      list.scrollTop = scroll;
    }
    if (!focus) {
      return;
    }
    if (at.id === 'repository') {
      $('[data-next]', stage).focus();
    } else if (at.id === 'name') {
      const field = $<HTMLInputElement>('#wz-name', stage);
      field.focus();
      field.select();
    } else {
      (
        $maybe('.wz-size.on', stage) ??
        $maybe('.wz-ex.on', stage) ??
        $maybe('.wz-body button', stage) ??
        $('[data-next]', stage)
      ).focus();
    }
  }
  /* draws the step again and leaves the focus on what was clicked */
  function show(selector: string): void {
    render(false);
    $maybe(selector, stage)?.focus();
  }

  function choose(id: string): void {
    if (id === sizeId) {
      return;
    }
    const chosen = catalogue.sizes.find(size => size.id === id);
    if (!chosen) {
      return;
    }
    /* another kind of solution starts from what is usual for it, and is no copy of an example */
    sizeId = id;
    exampleId = '';
    if (name === suggested) {
      name = '';
    }
    options.clear();
    aside.clear();
    reached = 0;
    for (const suggest of chosen.suggests) {
      options.add(suggest);
    }
  }

  /* an example in place of a kind of solution: the project is a copy of it, under a name of its own */
  function copy(id: string): void {
    const chosen = catalogue.examples.find(example => example.id === id);
    if (!chosen || id === exampleId) {
      return;
    }
    exampleId = id;
    sizeId = '';
    options.clear();
    aside.clear();
    reached = 0;
    if (!name || name === suggested) {
      name = suggested = free(chosen.name);
    }
  }

  async function createProject(): Promise<void> {
    busy = true;
    refused = '';
    render(false);
    try {
      const made = await projects.create({
        name,
        path,
        branch,
        workspaceId: into,
        sizeId,
        optionIds: [...options],
        recipeIds: kept().map(recipe => recipe.id),
        exampleId,
        remote: remote(),
      });
      /* the IDE page opens the project the visit remembers */
      visit.set('project', made.id);
      go('ide');
    } catch (error) {
      busy = false;
      /* the storage says why not: under the address where it is the address, and under the name otherwise */
      try {
        const why = reason(error);
        if (setup.host !== 'none' && /address/i.test(why)) {
          setup.refused = why;
        } else {
          refused = why;
          step = NAMING;
        }
      } finally {
        render();
      }
    }
  }

  /* while a project is being made, a click changes nothing */
  const idle =
    <A extends unknown[]>(does: (...args: A) => void) =>
    (...args: A): void => {
      if (!busy) {
        does(...args);
      }
    };
  const close = idle(() => {
    go('projects');
  });
  /* a copy of an example is asked nothing between the first step and the last */
  const back = idle(() => {
    step = exampleId && step === NAMING ? 0 : Math.max(0, step - 1);
    render();
  });
  const goTo = idle((to: number) => {
    step = to;
    render();
  });
  /* a second click on a kind of solution goes on with it */
  const pickSize = idle((id: string, again: boolean) => {
    choose(id);
    if (again) {
      step = 1;
      render();
    } else {
      show(`[data-size="${id}"]`);
    }
  });
  /* a second click on an example goes on with it, and so does Enter */
  const pickExample = idle((id: string, again: boolean) => {
    copy(id);
    if (again) {
      step = NAMING;
      render();
    } else {
      show(`[data-example="${id}"]`);
    }
  });
  function pressExample(id: string, key: string): boolean {
    if (busy || key !== 'Enter') {
      return false;
    }
    copy(id);
    step = NAMING;
    render();
    return true;
  }
  const toggleOption = idle((id: string) => {
    if (!options.delete(id)) {
      options.add(id);
    }
    show(`[data-opt="${id}"]`);
  });
  const toggleRecipe = idle((id: string) => {
    if (!aside.delete(id)) {
      aside.add(id);
    }
    show(`[data-rec="${id}"]`);
  });
  const keepAll = idle((all: boolean) => {
    aside.clear();
    if (!all) {
      for (const recipe of offered()) {
        aside.add(recipe.id);
      }
    }
    show(`[data-all="${all ? '1' : ''}"]`);
  });
  /* the kinds of solution are one choice: the arrow keys go from one to the next, and Enter goes on with the one that
     has the focus */
  function pressSize(id: string, key: string): boolean {
    if (busy) {
      return false;
    }
    const ids = catalogue.sizes.map(size => size.id);
    const i = ids.indexOf(id);
    const to =
      key === 'ArrowRight' || key === 'ArrowDown'
        ? ids[i + 1]
        : key === 'ArrowLeft' || key === 'ArrowUp'
          ? ids[i - 1]
          : key === 'Enter'
            ? id
            : undefined;
    if (!to) {
      return false;
    }
    choose(to);
    if (key === 'Enter') {
      step = 1;
      render();
    } else {
      show(`[data-size="${to}"]`);
    }
    return true;
  }
  /* what is typed in a field of the last step; a name that was refused is no longer said to be */
  function typed(field: 'name' | 'path' | 'branch', value: string): void {
    if (field === 'path') {
      path = value;
    } else if (field === 'branch') {
      branch = value;
    } else {
      name = value;
      suggested = '';
      refused = '';
      draw(stage, view());
    }
  }
  function next(): void {
    if (busy || (!sizeId && !exampleId)) {
      return;
    }
    if (step === NAMING) {
      /* a name is asked for, and one no other project has: what the storage would refuse, said on its own step */
      const wanted = name.trim();
      refused = !wanted
        ? 'A project needs a name.'
        : projects.list.some(project => project.name.toLowerCase() === wanted.toLowerCase())
          ? `There is already a project called "${wanted}".`
          : '';
      if (refused) {
        render();
        return;
      }
    }
    if (step < LAST) {
      step = exampleId && step === 0 ? NAMING : step + 1;
      render();
      return;
    }
    if (!keeps() && setup.check()) {
      render(false);
      return;
    }
    void createProject();
  }

  /* Escape leaves the wizard as Cancel does */
  addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      close();
    }
  });
  render();
  pageReady();
}

startStored(start);
