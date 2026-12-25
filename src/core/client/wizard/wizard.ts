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
import { Refused, visit, type RecipeElementInfo, type RecipeInfo } from '../../storage';
import { connect, visitsClone } from '../common/connect';
import { answersOf, folderIn, projectNameRefusal } from '../../storage/rules';
import { RemoteSetup } from '../common/tool/shared/repository';
import { KeptRemotes, Repository } from '../common/tool/shared/repository.tsx';
import {
  Asked,
  Brought,
  Described,
  Examples,
  Fields,
  Left,
  Named,
  Naming,
  NoRecipes,
  Proposals,
  Questions,
  Recipes,
  Sizes,
  Summary,
  ToolCard,
  Tools,
  Wizard,
  type Proposed,
} from './wizard.tsx';
import { cardOf, chooseField, keepProposed, keepTool, toolOptions, toolsOfFields, toolsSought } from './wizard-fields';
import { FIRST, proposalsOf, proposalsOfAnswers, questionsOf, type Proposal } from './wizard-guide';
import { keptFor } from './wizard-kept';
import {
  keptOf,
  madeOf,
  areasOf,
  asksNoRecipes,
  existingSays,
  goesOn,
  locationRefusal,
  refusalStep,
  asLastTime,
  isAsLastTime,
  keepArea,
  keptRemote,
  leftOf,
  linesOf,
  remembered,
  rememberedNow,
  restored,
  switchOption,
  type KeptRemote,
  type Offer,
  noAnswers,
  offeredOf,
  requestOf,
  startEmpty,
  startWithExample,
  startWithSize,
  started,
  stopsOf,
  type Stop,
} from './wizard-answers';
import type { Level } from './wizard-shared';
import { AREA, GROUP, SOLUTION } from '../../loader/system';
import { log } from '../../log';
import { present } from '../../platform/present';
import { SOFTWARE } from '../../platform/kind';
import { plural } from '../../storage/text';

const STEPS = [
  {
    id: 'size',
    label: 'Project',
    title: 'What is the project for?',
    about: 'Choose one or more. Each brings the tools that are made for it.',
  },
  {
    id: 'tools',
    label: 'Tools',
    title: 'Which tools does it start with?',
    about: 'The tools of what the project is for. Keep the ones it starts with: every other can be added later.',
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
  const { catalogue, identity, projects } = storage;
  await Promise.all([
    catalogue.load(),
    identity.load(),
    projects.load(),
    catalogue.loadWizard(),
    catalogue.loadIcons(),
  ]);
  addIcons(catalogue.icons.drawings);
  const stage = $('#wz-stage');

  let step = 0;
  let reached = 0;
  /* what the page shows of a step, and no answer: what is typed to find a choice or a recipe, and the questions and
     the areas that are open */
  let sought = '';
  /* what a person typed of what they want to do: it is read for the proposals while the first step shows, and is kept
     nowhere, sent nowhere and gone with the page (etalii.adp spec 127, FR-016) */
  let described = '';
  /* the questions for a person who does not know what to type, while they are asked: the one that is asked and what
     was answered. Like the description, it is of the open page only. */
  let helping: { at: number; said: Record<string, string[]> } | null = null;
  const openQuestions = new Set<string>();
  const openAreas = new Set<string>();
  let busy = false;
  /* what the storage refused the name for, until another name is typed */
  let refused = '';
  /* whether a name was asked for and not given: an empty name is said to be missing only then */
  let pressed = false;
  /* what the wizard was told (wizard-answers.ts); the workspace is the person's first until another is chosen */
  const answers = noAnswers(projects.makesIn[0]?.id ?? '');
  /* where the repository goes (spec 106) */
  const setup = new RemoteSetup(catalogue.hosting, () => answers.name, 'none', visitsClone);
  /* the repository the project is made in where it is one already, and its remotes (spec 106, FR-003), for the name,
     the path and the workspace it was asked for */
  let existing: { folder: string; remotes: Array<{ name: string; address: string }> } | null = null;
  let existingFor = '';
  const keeps = (): boolean => !!existing?.remotes.length;
  /* the answer that is on its way, which a project that is made waits for */
  let asking: Promise<void> = Promise.resolve();
  function askExisting(): void {
    const key = [answers.name.trim(), answers.path.trim(), answers.workspace].join('\n');
    if (key === existingFor) {
      return;
    }
    existingFor = key;
    existing = null;
    asking = projects.repositoryAt(answers.name.trim(), answers.path.trim(), answers.workspace).then(at => {
      if (existingFor !== key) {
        return;
      }
      existing = at;
      /* what the summary says of the location follows, on whichever step; the focus stays where it is */
      if (!busy) {
        render(false);
      }
    });
  }
  /* It is asked on every step, a short pause after the name, the location or the workspace changed (spec 125,
     FR-023), once it is said what is being built and under which name. */
  let pause: ReturnType<typeof setTimeout> | undefined;
  function askSoon(): void {
    clearTimeout(pause);
    pause = setTimeout(() => {
      if (started(answers) && answers.name.trim()) {
        askExisting();
      }
    }, 300);
  }

  /* What this browser keeps of the wizard for who is signed in (wizard-kept.ts): the answers of a wizard that was
     left, which are offered and applied only when asked, and what the last project remembers, which is filled in. */
  const keptIn = keptFor(identity.user.id);
  let entry = keptIn.read(new Date());
  const askedOf = (sizeId: string): Set<string> =>
    new Set(catalogue.questionsFor(sizeId).flatMap(question => question.options.map(option => option.id)));
  const offerNow = (): Offer => ({
    sizes: catalogue.sizes,
    examples: catalogue.examples,
    asked: askedOf,
    fields: catalogue.fields.map(field => field.id),
    toolsOf: fields => toolOptions(fields, catalogue.tools),
    recipes: catalogue.recipes,
    workspaces: projects.makesIn.map(workspace => workspace.id),
    services: catalogue.hosting.map(service => service.id),
    steps: STEPS.length,
  });
  function goesTo(remote: KeptRemote | undefined): void {
    setup.choose(remote?.host ?? 'none');
    for (const [name, value] of Object.entries(remote?.fields ?? {})) {
      setup.field(name, value);
    }
  }
  let waiting = entry.left ? restored(entry.left, offerNow()) : undefined;
  if (entry.left && !waiting) {
    delete entry.left;
    keptIn.write(entry);
  }
  if (entry.last) {
    const last = rememberedNow(entry.last, offerNow());
    answers.workspace = last.workspace || answers.workspace;
    answers.branch = last.branch || answers.branch;
    goesTo(last.remote);
    /* the fields of the last project are chosen again, each with what is usual for it (etalii.adp spec 127, FR-024) */
    for (const field of last.fields) {
      chooseField(answers, field, catalogue.tools);
    }
  }
  /* what the wizard was told when it opened, before a person told it anything: a wizard that is left as it opened
     leaves nothing to go on with, and says nothing of what stops a project */
  const told = (): string =>
    JSON.stringify([
      answers.name,
      answers.sizeId,
      answers.exampleId,
      answers.empty,
      answers.fields,
      [...answers.options],
      [...answers.aside],
      answers.path,
    ]);
  const opened = told();
  const acted = (): boolean => told() !== opened;
  /* how many things that were kept are no longer offered, said on the step that was gone on with */
  let gone = 0;
  let saysGone = false;
  /* whether the project was made: what was left is then no longer to go on with */
  let made = false;
  /* an address that was typed over the one a hosting service makes is another address: its parts do not say it */
  const keptNow = (): KeptRemote | undefined =>
    keptRemote(setup.typed !== null && setup.host !== 'none' ? 'other' : setup.host, setup.fields);
  /* the wizard is left: what it was told is kept, where it was said what is being built */
  function leave(): void {
    const left = made || !acted() ? undefined : leftOf(answers, step, keptNow(), new Date());
    if (left) {
      entry.left = left;
      keptIn.write(entry);
    }
  }
  addEventListener('pagehide', leave);

  const size = () => catalogue.sizes.find(size => size.id === answers.sizeId);
  const example = () => catalogue.examples.find(example => example.id === answers.exampleId);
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
  const offered = (): RecipeInfo[] => offeredOf(answers, catalogue.recipes);
  const kept = (): RecipeInfo[] => keptOf(answers, catalogue.recipes);
  /* the names the projects that are there have */
  const taken = (): string[] => projects.list.map(project => project.name);
  /* what keeps the project from being made now, and the step each is about */
  const stops = (): Stop[] =>
    stopsOf(answers, taken(), keeps() ? '' : setup.problem(), locationRefusal(place(), projects.list));
  /* why the name cannot be used, to say beside it: a missing name only once it was asked for */
  const nameRefused = (): string =>
    refused || (answers.name.trim() || pressed ? projectNameRefusal(answers.name, taken()) : '');

  /* the hierarchy the recipes that are kept make: an area for each that has something, and a group two recipes share
     once */
  function hierarchy(): Level[] {
    const mine = kept();
    const areas: Level[] = [];
    const put = (parent: Level, element: RecipeElementInfo, from: string): void => {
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
          from: [],
          children: [],
        };
        parent.children.push(level);
      }
      level.from.push(from);
      for (const child of element.children) {
        put(level, child, from);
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
        from: [],
        children: [],
      };
      for (const picked of recipes) {
        for (const element of picked.elements) {
          put(level, element, picked.id);
        }
      }
      areas.push(level);
    }
    return areas;
  }
  const countOf = (list: readonly Level[]): number =>
    list.reduce((count, level) => count + 1 + countOf(level.children), 0);
  /* the fields that are chosen, as the catalogue has them and in its order */
  const fields = () => catalogue.fields.filter(field => answers.fields.includes(field.id));
  /* the steps that ask nothing of what is being made (etalii.adp spec 127, FR-025): all between the first and the name
     for a copy of an example and an empty project, that of the tools where no field with tools is chosen, and those on
     technology and delivery for a project that is no software */
  const skipped = (): number[] => {
    if (asksNoRecipes(answers)) {
      return STEPS.flatMap((_one, i) => (i > 0 && i < NAMING ? [i] : []));
    }
    /* the tools are those of the fields that are no software, which has its questions instead */
    const tools = toolsOfFields(answers.fields, catalogue.tools).length > 0;
    return STEPS.flatMap((one, i) =>
      (one.id === 'tools' && !tools) || ((one.id === 'technology' || one.id === 'delivery') && !answers.sizeId)
        ? [i]
        : [],
    );
  };
  /* the step after or before one, past those that ask nothing */
  const beside = (from: number, by: 1 | -1): number => {
    const none = skipped();
    let to = from + by;
    while (none.includes(to)) {
      to += by;
    }
    return Math.min(Math.max(to, 0), LAST);
  };
  /* what the project will say of itself in the list */
  const summary = (): string => {
    const chosen = size();
    if (answers.empty) {
      return 'Empty project';
    }
    if (!chosen && answers.fields.length) {
      const items = hierarchy().reduce((count, level) => count + countOf(level.children), 0);
      return `${fields()
        .map(field => field.label)
        .join(', ')} · ${plural(items, 'item')}`;
    }
    return chosen
      ? madeOf(
          chosen,
          hierarchy().reduce((count, level) => count + countOf(level.children), 0),
          kept().length,
        )
      : '';
  };
  /* where it is kept: the location that was typed, or the folder made of its name in the workspace */
  const place = (): string =>
    answers.path.trim() ||
    folderOf(answers.name, projects.makesIn.find(workspace => workspace.id === answers.workspace)?.folder);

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
        helping ? null : h(Fields, { fields: catalogue.fields, chosen: answers.fields, choose: pickField }),
        h(Described, { described, describe, helping: !!helping, help }),
        ...(helping
          ? [asked()]
          : [
              described.trim()
                ? h(Proposals, {
                    proposed: proposed(),
                    none: 'Nothing fits these words. Choose above what the project is for.',
                    keep: pickProposed,
                    point,
                  })
                : null,
              h(Brought, {
                groups: fields()
                  .filter(field => !field.software)
                  .map(field => ({ field, tools: toolsOfFields([field.id], catalogue.tools) })),
                kept: answers.options,
                toggle: pickTool,
                point,
                kinds: answers.fields.includes(SOFTWARE)
                  ? h(Sizes, {
                      sizes: catalogue.sizes,
                      sizeId: answers.sizeId,
                      choose: pickSize,
                      press: pressSize,
                      label: 'Kind of software',
                    })
                  : null,
              }),
              /* the proposals take the place of the examples while something is typed */
              described.trim()
                ? null
                : h(Examples, {
                    fieldOf: id => catalogue.fields.find(field => field.id === id)?.label ?? '',
                    examples: catalogue.examples,
                    exampleId: answers.exampleId,
                    choose: pickExample,
                    press: pressExample,
                    empty: answers.empty,
                    chooseEmpty: pickEmpty,
                  }),
            ]),
      );
    }
    if (id === 'tools') {
      return h(Tools, {
        key: id,
        groups: fields()
          .filter(field => !field.software)
          .map(field => ({ field, tools: toolsSought(toolsOfFields([field.id], catalogue.tools), sought) })),
        kept: answers.options,
        toggle: pickTool,
        point,
        sought,
        seek,
      });
    }
    if (id === 'technology' || id === 'delivery') {
      const usual = new Set(size()?.suggests);
      return h(Questions, {
        key: id,
        lines: linesOf(
          catalogue.questionsFor(answers.sizeId).filter(question => question.step === id),
          option => answers.options.has(option) || usual.has(option) || answers.touched.has(option),
          openQuestions,
          sought,
        ),
        chosen: answers.options,
        sought,
        toggle: toggleOption,
        open: openQuestion,
        seek,
        says,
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
        lines: areasOf(catalogue.areas, all, answers.aside, openAreas, sought),
        offered: all.length,
        aside: answers.aside,
        sought,
        kept: kept().length,
        tree: hierarchy(),
        name: answers.name,
        root,
        brief: brief && { name: catalogue.brief, icon: brief.icon, colour: brief.colour },
        toggle: toggleRecipe,
        all: keepAll,
        open: openArea,
        area: toggleArea,
        seek,
        points,
      });
    }
    const copied = example();
    return h(Naming, {
      key: id,
      name: answers.name,
      path: answers.path,
      branch: copied ? copied.branch : answers.branch,
      fixed: !!copied,
      folder: folderOf(answers.name, projects.makesIn.find(workspace => workspace.id === answers.workspace)?.folder),
      workspaces: projects.makesIn,
      chosen: answers.workspace,
      choose: id => {
        answers.workspace = id;
        askSoon();
        render(false);
      },
      refused: nameRefused(),
      icon: copied ? copied.icon : (size()?.icon ?? catalogue.kind(SOLUTION).icon),
      summary: copied ? `A copy of ${copied.name} · ${copied.summary}` : summary(),
      asked: copied
        ? [['It shows', copied.parts]]
        : answersOf(answers.sizeId ? catalogue.questionsFor(answers.sizeId) : [], answers.options),
      typed,
    });
  }

  /* where the repository goes, as the summary says it: what the location holds already comes first */
  function repositorySays(): string {
    if (!started(answers)) {
      return '';
    }
    const goes = setup.service()?.name ?? (setup.host === 'none' ? 'No remote' : 'Another address');
    const joins = existingSays(existing);
    if (!joins) {
      return goes;
    }
    return keeps() || setup.host === 'none' ? joins : `${joins} · ${goes}`;
  }

  /* the wizard as it is now */
  function view(): ComponentChild {
    const at = STEPS[step];
    return h(Wizard, {
      labels: STEPS.map(step => step.label),
      step,
      reached,
      sized: goesOn(answers),
      skipped: skipped(),
      creates: !stops().length,
      named:
        at.id === 'size'
          ? h(Named, { name: answers.name, refused: nameRefused(), typed: value => typed('name', value) })
          : null,
      summary: h(Summary, {
        name: answers.name.trim(),
        made: example() ? `A copy of ${example()?.name}` : summary(),
        place: started(answers) ? place() : '',
        repository: repositorySays(),
        stops: (started(answers) && acted()) || answers.name.trim() ? stops() : [],
        go: toStop,
        last: lastState(),
        asLast,
        gone,
      }),
      left: at.id === 'size' && waiting ? h(Left, { ...leftSays(), goOn, again: startAgain }) : null,
      forget: at.id === 'size' && (entry.left || entry.last) ? forget : null,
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
      on: { close, back, step: goTo, next, create },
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
    askSoon();
    /* what was typed to find something is of the step it was typed on, and so is what was said to be left out */
    if (step !== shows) {
      point(null);
      sought = '';
      gone = saysGone ? gone : 0;
    }
    saysGone = false;
    const scroll = $maybe('.wz-list', stage)?.scrollTop ?? 0;
    /* a picture of the step that is left, taken while it still shows */
    const left = step === shows || still ? null : $maybe('.wz-page:not(.was)', stage);
    const was = left ? (left.cloneNode(true) as HTMLElement) : null;
    draw(stage, view());
    turn(was, step > shows ? 1 : -1);
    shows = step;
    const list = $maybe('.wz-list', stage);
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
    if (id === answers.sizeId) {
      return;
    }
    const chosen = catalogue.sizes.find(size => size.id === id);
    if (!chosen) {
      return;
    }
    /* another kind of solution starts from what is usual for it, and is no copy of an example */
    startWithSize(answers, chosen, askedOf(chosen.id), catalogue.recipes, toolOptions(answers.fields, catalogue.tools));
    reached = 0;
  }

  /* an example in place of a kind of solution: the project is a copy of it, under a name of its own */
  function copy(id: string): void {
    const chosen = catalogue.examples.find(example => example.id === id);
    if (!chosen || id === answers.exampleId) {
      return;
    }
    startWithExample(answers, chosen, free);
    refused = '';
    reached = 0;
  }

  async function createProject(): Promise<void> {
    busy = true;
    refused = '';
    render(false);
    try {
      /* what the location holds already decides whether a remote is set: the answer is waited for */
      clearTimeout(pause);
      askExisting();
      await asking;
      const project = await projects.create(requestOf(answers, catalogue.recipes, remote()));
      /* what was left is made, and the next project starts from where this one went */
      made = true;
      delete entry.left;
      entry.last = remembered(entry.last, answers, catalogue.recipes, keeps() ? undefined : keptNow());
      keptIn.write(entry);
      /* the IDE page opens the project the visit remembers */
      visit.set('project', project.id);
      go('ide');
    } catch (error) {
      busy = false;
      /* the storage says why not: under the address where it is the address, and under the name otherwise */
      try {
        const why = reason(error);
        const about = refusalStep(error instanceof Refused ? error.code : '', why, setup.host !== 'none');
        if (about === 'repository') {
          setup.refused = why;
          step = LAST;
        } else {
          refused = why;
          /* a name is asked on the first step too: a person who made the project there stays there */
          step = about === 'name' && step === 0 ? 0 : NAMING;
        }
        render();
        if (about === 'location') {
          $maybe<HTMLInputElement>('#wz-path', stage)?.focus();
        }
      } catch (unknown) {
        render();
        throw unknown;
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
    leave();
    go('projects');
  });
  /* goes on with the wizard that was left, at the step it was at */
  const goOn = idle(() => {
    if (!waiting) {
      return;
    }
    Object.assign(answers, waiting.answers);
    goesTo(waiting.remote);
    step = skipped().includes(waiting.step) ? beside(waiting.step, 1) : waiting.step;
    reached = step;
    gone = waiting.gone;
    saysGone = true;
    waiting = undefined;
    render();
  });
  const startAgain = idle(() => {
    waiting = undefined;
    delete entry.left;
    keptIn.write(entry);
    render();
  });
  const forget = idle(() => {
    waiting = undefined;
    entry = { version: entry.version };
    keptIn.forget();
    render();
  });
  /* what was being made, and at which step and when it was left */
  function leftSays(): { what: string; where: string } {
    const was = waiting?.answers;
    const days = Math.floor((Date.now() - Date.parse(entry.left?.at ?? '')) / 86_400_000);
    let when = `${days} days ago`;
    if (days <= 0) {
      when = 'today';
    } else if (days === 1) {
      when = 'yesterday';
    }
    let of = 'Empty project';
    if (was?.sizeId) {
      of = catalogue.sizes.find(one => one.id === was.sizeId)?.label ?? '';
    } else if (was?.exampleId) {
      of = `A copy of ${catalogue.examples.find(one => one.id === was.exampleId)?.name ?? ''}`;
    }
    if (was && !was.sizeId && was.fields.length) {
      of = catalogue.fields
        .filter(field => was.fields.includes(field.id))
        .map(field => field.label)
        .join(', ');
    }
    return {
      what: was?.name.trim() || 'A project without a name',
      where: `${of} · left at ${STEPS[waiting?.step ?? 0].label}, ${when}`,
    };
  }
  /* the choices of the last project of this kind, or the usual ones again */
  const lastOfKind = () => (answers.sizeId ? entry.last?.kinds[answers.sizeId] : undefined);
  const lastState = (): 'offered' | 'taken' | '' => {
    const chosen = size();
    const last = lastOfKind();
    if (!chosen || !last) {
      return '';
    }
    const asked = askedOf(chosen.id);
    if (!isAsLastTime(answers, last, asked)) {
      return 'offered';
    }
    const usual = new Set(chosen.suggests);
    return answers.options.size === usual.size && [...usual].every(option => answers.options.has(option))
      ? ''
      : 'taken';
  };
  const asLast = idle((take: boolean) => {
    const chosen = size();
    const last = lastOfKind();
    if (!chosen || !last) {
      return;
    }
    if (take) {
      gone = asLastTime(answers, last, chosen, askedOf(chosen.id), catalogue.recipes);
      saysGone = true;
    } else {
      answers.touched.clear();
      startWithSize(
        answers,
        chosen,
        askedOf(chosen.id),
        catalogue.recipes,
        toolOptions(answers.fields, catalogue.tools),
      );
    }
    show('.wz-last');
  });
  /* a copy of an example is asked nothing between the first step and the last */
  const back = idle(() => {
    step = beside(step, -1);
    render();
  });
  const goTo = idle((to: number) => {
    step = to;
    render();
  });
  /* a field of work is chosen, or no longer; the project can be for more than one */
  const pickField = idle((id: string) => {
    chooseField(answers, id, catalogue.tools, askedOf(answers.sizeId));
    refused = '';
    reached = 0;
    show(`[data-field="${id}"]`);
  });
  /* The card of the tool that is pointed at or has the focus, over the page and no part of a step, so that showing it
     moves nothing. It is under the tool where there is room, and over it where there is none. */
  const cardAt = document.createElement('div');
  document.body.append(cardAt);
  draw(cardAt, h(ToolCard, { card: null }));
  function point(id: string | null, at?: HTMLElement): void {
    const tool = id && at ? catalogue.tools.find(one => one.id === id) : undefined;
    if (!tool || !at) {
      draw(cardAt, h(ToolCard, { card: null }));
      return;
    }
    const recipe = catalogue.recipes.find(one => one.id === tool.recipe);
    const made = (recipe?.elements ?? []).map(element => element.name);
    const box = at.getBoundingClientRect();
    draw(cardAt, h(ToolCard, { card: cardOf(tool, recipe?.area ?? '', made, box, innerWidth, innerHeight) }));
  }
  /* the tools and the choices that fit what is typed, as the page shows them */
  const fitting = (): Proposal[] =>
    helping
      ? proposalsOfAnswers(helping.said, catalogue.fields, catalogue.tools)
      : proposalsOf(described, catalogue.tools, catalogue.choices);
  /* the question that is asked, or after the last one what the answers propose */
  function asked(): ComponentChild {
    const now = helping ?? { at: 0, said: {} };
    const questions = questionsOf(catalogue.fields, catalogue.tools, now.said);
    const question = now.at < questions.length ? questions[now.at] : undefined;
    if (!question) {
      return h(Proposals, {
        proposed: proposed(),
        none: 'Nothing was chosen. Go back to the fields, or say what you want to do.',
        keep: pickProposed,
        point,
      });
    }
    const on = idle((passed: boolean) => {
      if (passed) {
        now.said[question.id] = [];
      }
      now.at++;
      render(false);
      ($maybe('.wz-say', stage) ?? $maybe('.wz-prop', stage) ?? $maybe('[data-help]', stage))?.focus();
    });
    return h(Asked, {
      title: question.title,
      at: now.at + 1,
      /* how many there are is known once the first is answered */
      of: Math.max(questions.length, now.at === 0 ? 2 : 0),
      answers: question.answers,
      chosen: now.said[question.id] ?? [],
      answer: idle((answer: string) => {
        const said = (now.said[question.id] ??= []);
        const at = said.indexOf(answer);
        at < 0 ? said.push(answer) : said.splice(at, 1);
        show(`[data-ans="${answer}"]`);
      }),
      on: {
        next: () => {
          on(false);
        },
        pass: () => {
          on(true);
        },
      },
    });
  }
  /* the questions are asked from the first, or left for the fields */
  const help = idle(() => {
    helping = helping ? null : { at: 0, said: { [FIRST]: [] } };
    described = '';
    point(null);
    render(false);
    $maybe(helping ? '.wz-say' : '[data-help]', stage)?.focus();
  });
  function proposed(): Proposed[] {
    const software = catalogue.fields.find(field => field.software);
    return fitting().flatMap(proposal => {
      const tool = catalogue.tools.find(one => one.id === proposal.tool);
      const choice = catalogue.choices.find(one => one.id === proposal.choice);
      const field = tool ? catalogue.fields.find(one => one.id === tool.field) : software;
      const option = tool?.option ?? choice?.id;
      const said = tool ?? choice;
      return said && option
        ? [
            {
              id: said.id,
              label: said.label,
              about: said.about,
              icon: tool?.icon ?? field?.icon ?? '',
              field: field?.label ?? '',
              why: helping
                ? `For ${proposal.reasons.join(', ')}`
                : `Fits ${proposal.reasons.map(word => `"${word}"`).join(', ')}`,
              here: tool?.here ?? true,
              kept: answers.options.has(option) && answers.fields.includes(field?.id ?? ''),
              tool: !!tool,
            },
          ]
        : [];
    });
  }
  const describe = idle((text: string) => {
    helping = null;
    described = text;
    render(false);
  });
  /* a proposal is kept, or put back */
  const pickProposed = idle((id: string) => {
    const proposal = fitting().find(one => (one.tool ?? one.choice) === id);
    if (proposal) {
      keepProposed(answers, proposal, catalogue.tools);
      refused = '';
      reached = 0;
      show(`[data-prop="${id}"]`);
    }
  });
  /* a tool of a field that is chosen is kept, or put back */
  const pickTool = idle((id: string) => {
    const tool = catalogue.tools.find(one => one.id === id);
    if (tool) {
      keepTool(answers, tool, catalogue.tools);
      show(`[data-tool="${id}"]`);
    }
  });
  /* a second click on a kind of solution goes on with it */
  const pickSize = idle((id: string, again: boolean) => {
    choose(id);
    if (again) {
      step = beside(0, 1);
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
  /* a project with nothing in it: a second click goes on with it, to its name and where it is kept */
  const pickEmpty = idle((again: boolean) => {
    if (!answers.empty) {
      startEmpty(answers);
      refused = '';
      reached = 0;
    }
    if (again) {
      step = NAMING;
      render();
    } else {
      show('[data-empty]');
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
    switchOption(answers, id);
    show(`[data-opt="${id}"]`);
  });
  const flip = (set: Set<string>, id: string): void => {
    if (!set.delete(id)) {
      set.add(id);
    }
  };
  const openQuestion = idle((id: string) => {
    flip(openQuestions, id);
    show(`[data-more="${id}"]`);
  });
  const openArea = idle((name: string) => {
    flip(openAreas, name);
    show(`[data-fold="${name}"]`);
  });
  const toggleArea = idle((name: string) => {
    keepArea(answers, offered(), name);
    show(`[data-keep="${name}"]`);
  });
  /* what is typed to find a choice or a recipe: the field keeps the focus */
  const seek = idle((text: string) => {
    sought = text;
    render(false);
    if (!text) {
      $maybe('#wz-seek', stage)?.focus();
    }
  });
  /* what a small switch is, said under the questions while it is pointed at or has the focus */
  function says(text: string): void {
    const line = $maybe('.wz-said', stage);
    if (line) {
      line.textContent = text;
    }
  }
  /* The recipe that is pointed at or has the focus marks what it adds in the hierarchy, and the hierarchy shows the
     first of it; it does not glide there for who asked for less motion. */
  const at = { pointer: '', focus: '' };
  function points(by: 'pointer' | 'focus', recipe: string): void {
    at[by] = recipe;
    /* the one with the focus where there is one: leaving it gives the hierarchy back to the one that is pointed at */
    const id = at.focus || at.pointer;
    const tree = $maybe('.wz-tree', stage);
    if (!tree) {
      return;
    }
    let first: HTMLElement | undefined;
    for (const row of tree.querySelectorAll<HTMLElement>('.wz-row')) {
      const mine = !!id && (row.dataset.from ?? '').split(' ').includes(id);
      row.classList.toggle('mark', mine);
      if (mine) {
        first ??= row;
      }
    }
    if (!first) {
      return;
    }
    const top = first.offsetTop - tree.offsetTop;
    if (top < tree.scrollTop || top + first.offsetHeight > tree.scrollTop + tree.clientHeight) {
      tree.scrollTo({ top: Math.max(0, top - first.offsetHeight * 2), behavior: still ? 'auto' : 'smooth' });
    }
  }
  const toggleRecipe = idle((id: string) => {
    if (!answers.aside.delete(id)) {
      answers.aside.add(id);
    }
    show(`[data-rec="${id}"]`);
  });
  const keepAll = idle((all: boolean) => {
    answers.aside.clear();
    if (!all) {
      for (const recipe of offered()) {
        answers.aside.add(recipe.id);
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
      step = beside(0, 1);
      render();
    } else {
      show(`[data-size="${to}"]`);
    }
    return true;
  }
  /* what is typed in a field of the last step; a name that was refused is no longer said to be */
  function typed(field: 'name' | 'path' | 'branch', value: string): void {
    if (field === 'path') {
      answers.path = value;
    } else if (field === 'branch') {
      answers.branch = value;
    } else {
      answers.name = value;
      answers.named = 'typed';
    }
    refused = '';
    if (field !== 'branch') {
      askSoon();
    }
    /* the summary and what stops the project follow what is typed; the field keeps the focus */
    draw(stage, view());
  }
  function next(): void {
    if (busy || !goesOn(answers)) {
      return;
    }
    if (step === NAMING) {
      /* a name is asked for, and one no other project has: what the storage would refuse, said on its own step */
      pressed = true;
      if (nameRefused()) {
        render();
        return;
      }
    }
    if (step < LAST) {
      step = beside(step, 1);
      render();
      return;
    }
    create();
  }
  /* Makes the project of the answers as they are, on whatever step: a step that was not visited has what is usual
     (etalii.adp spec 125, FR-002 to FR-004). What stops it is said, on the step it is about. */
  function create(): void {
    if (busy) {
      return;
    }
    const [stop] = stops();
    if (stop) {
      toStop(stop);
      return;
    }
    void createProject();
  }
  /* goes to the step that something that stops the project is about, and says it there */
  function toStop(stop: Stop): void {
    if (busy) {
      return;
    }
    if (stop.step === 'repository') {
      setup.check();
      step = LAST;
    } else if (stop.step === 'location') {
      step = NAMING;
    } else {
      pressed = true;
      step = step === NAMING ? NAMING : 0;
    }
    render();
    if (stop.step === 'location') {
      $maybe<HTMLInputElement>('#wz-path', stage)?.focus();
    } else if (stop.step !== 'repository') {
      $maybe<HTMLInputElement>('#wz-name', stage)?.focus();
    }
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
