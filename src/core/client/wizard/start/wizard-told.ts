/* What the wizard is told and keeps: the catalogue, the answers, and what stops it. */
import { startPage } from '../../portal/page';
import { connect, visitsClone } from '../../portal/connect';
import { addIcons } from '../../portal/symbols';
import { $ } from '../../portal/dom';
import type { WizardState } from './wizard-state';
import {
  type Answers,
  type Stop,
  asksNoRecipes,
  existingSays,
  keptOf,
  locationRefusal,
  madeOf,
  noAnswers,
  offeredOf,
  started,
  stopsOf,
} from '../choices';
import { RemoteSetup } from '../../portal/tool/kit/repository';
import { type Kept, keptFor } from '../wizard-kept';
import { type Offer, leftOf, rememberedNow, restored } from '../restored';
import { chooseField, toolOptions, toolsOfFields } from '../wizard-fields';
import { STEPS, folderOf } from '../steps';
import { KEPT_VERSION, type KeptRemote, keptRemote } from '../wizard-answers';
import type { RecipeElementInfo, RecipeInfo } from '../../../storage';
import { projectNameRefusal } from '../../../storage/rules/names-and-paths';
import type { Level } from '../wizard-shared';
import { log } from '../../../log';
import { AREA, GROUP } from '../../../loader/system';
import { plural } from '../../../storage/text';
import type { ProjectExampleInfo, SolutionSizeInfo, Storage, WizardFieldInfo } from '../../../storage';

/** What the rest of it takes of this. */
export interface ReadyWizardParts {
  readonly page: { render: (focus?: boolean) => void };
  readonly stage: HTMLElement;
  readonly answers: Answers;
  readonly catalogue: Storage['catalogue'];
  readonly askedOf: (sizeId: string) => Set<string>;
  readonly wizard: WizardState;
  readonly leave: () => void;
  readonly goesTo: (remote: KeptRemote | undefined) => void;
  readonly skipped: () => number[];
  readonly beside: (from: number, by: 1 | -1) => number;
  readonly keptIn: Kept;
  readonly size: () => SolutionSizeInfo | undefined;
  readonly free: (wanted: string) => string;
  readonly askExisting: () => void;
  readonly projects: Storage['projects'];
  readonly remote: () => string;
  readonly keeps: () => boolean;
  readonly keptNow: () => KeptRemote | undefined;
  readonly setup: RemoteSetup;
  readonly LAST: number;
  readonly NAMING: number;
  readonly openQuestions: Set<string>;
  readonly openAreas: Set<string>;
  readonly offered: () => RecipeInfo[];
  readonly fields: () => WizardFieldInfo[];
  readonly kept: () => RecipeInfo[];
  readonly hierarchy: () => Level[];
  readonly example: () => ProjectExampleInfo | undefined;
  readonly askSoon: () => void;
  readonly nameRefused: () => string;
  readonly summary: () => string;
  readonly stops: () => Stop[];
  readonly place: () => string;
  readonly repositorySays: () => string;
  readonly acted: () => boolean;
}

/** What the wizard is told and keeps: the catalogue, the answers, and what stops it. */
export async function readyWizard(): Promise<ReadyWizardParts> {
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
  /* what draws the wizard again, for whatever changes what it shows */
  const page: { render: (focus?: boolean) => void } = { render: () => undefined };
  /* What the wizard was told so far, and how far it is. */
  const wizard: WizardState = {
    step: 0,
    reached: 0,
    sought: '',
    described: '',
    helping: null,
    busy: false,
    refused: '',
    pressed: false,
    existing: null,
    existingFor: '',
    asking: Promise.resolve(),
    pause: undefined,
    entry: { version: KEPT_VERSION },
    waiting: undefined,
    gone: 0,
    saysGone: false,
    made: false,
    shows: 0,
  };
  const openQuestions = new Set<string>();
  const openAreas = new Set<string>();
  /* what the wizard was told (wizard-answers.ts); the workspace is the person's first until another is chosen */
  const answers = noAnswers(projects.makesIn[0]?.id ?? '');
  /* where the repository goes (spec 106) */
  const setup = new RemoteSetup(catalogue.hosting, () => answers.name, 'none', visitsClone);
  const keeps = (): boolean => !!wizard.existing?.remotes.length;
  wizard.asking = Promise.resolve();
  function askExisting(): void {
    const key = [answers.name.trim(), answers.path.trim(), answers.workspace].join('\n');
    if (key === wizard.existingFor) {
      return;
    }
    wizard.existingFor = key;
    wizard.existing = null;
    wizard.asking = projects.repositoryAt(answers.name.trim(), answers.path.trim(), answers.workspace).then(at => {
      if (wizard.existingFor !== key) {
        return;
      }
      wizard.existing = at;
      /* what the summary says of the location follows, on whichever step; the focus stays where it is */
      if (!wizard.busy) {
        page.render(false);
      }
    });
  }
  function askSoon(): void {
    clearTimeout(wizard.pause);
    wizard.pause = setTimeout(() => {
      if (started(answers) && answers.name.trim()) {
        askExisting();
      }
    }, 300);
  }
  /* What this browser keeps of the wizard for who is signed in (wizard-kept.ts): the answers of a wizard that was
     left, which are offered and applied only when asked, and what the last project remembers, which is filled in. */
  const keptIn = keptFor(identity.user.id);
  wizard.entry = keptIn.read(new Date());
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
  wizard.waiting = wizard.entry.left ? restored(wizard.entry.left, offerNow()) : undefined;
  if (wizard.entry.left && !wizard.waiting) {
    delete wizard.entry.left;
    keptIn.write(wizard.entry);
  }
  if (wizard.entry.last) {
    const last = rememberedNow(wizard.entry.last, offerNow());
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
  /* an address that was typed over the one a hosting service makes is another address: its parts do not say it */
  const keptNow = (): KeptRemote | undefined =>
    keptRemote(setup.typed !== null && setup.host !== 'none' ? 'other' : setup.host, setup.fields);
  /* the wizard is left: what it was told is kept, where it was said what is being built */
  function leave(): void {
    const left = wizard.made || !acted() ? undefined : leftOf(answers, wizard.step, keptNow(), new Date());
    if (left) {
      wizard.entry.left = left;
      keptIn.write(wizard.entry);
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
    wizard.refused || (answers.name.trim() || wizard.pressed ? projectNameRefusal(answers.name, taken()) : '');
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
  /* where the repository goes, as the summary says it: what the location holds already comes first */
  function repositorySays(): string {
    if (!started(answers)) {
      return '';
    }
    const goes = setup.service()?.name ?? (setup.host === 'none' ? 'No remote' : 'Another address');
    const joins = existingSays(wizard.existing);
    if (!joins) {
      return goes;
    }
    return keeps() || setup.host === 'none' ? joins : `${joins} · ${goes}`;
  }
  return {
    page,
    stage,
    answers,
    catalogue,
    askedOf,
    wizard,
    leave,
    goesTo,
    skipped,
    beside,
    keptIn,
    size,
    free,
    askExisting,
    projects,
    remote,
    keeps,
    keptNow,
    setup,
    LAST,
    NAMING,
    openQuestions,
    openAreas,
    offered,
    fields,
    kept,
    hierarchy,
    example,
    askSoon,
    nameRefused,
    summary,
    stops,
    place,
    repositorySays,
    acted,
  };
}
