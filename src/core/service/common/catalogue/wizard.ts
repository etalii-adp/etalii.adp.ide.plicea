/* What the New Project wizard asks and what it makes of the answers: the sizes a solution comes in, the questions on
   technology and delivery, and the recipes. A recipe is a set of elements that belong together; the recipes a person
   keeps become the hierarchy of the new project, where they are composed further. What is of one tool, each tool says
   in its disk/wizard.ts (etalii.adp spec 110, FR-005): the options it is chosen by, the languages it names
   projects and files in, and its recipes. What is said here is no tool's: the sizes, the questions, the steps and the
   areas, with their order and icons. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type {
  RecipeAreaSchema,
  RecipeElementSchema,
  RecipeSchema,
  SolutionSizeSchema,
  WizardFieldSchema,
  WizardQuestionSchema,
  WizardToolSchema,
} from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { log } from '../../../log';
import { PACKAGES } from '../../../loader/packaged';
import { once, toolDiscoveries, toolsNotHere, userTools } from '../../../loader/set';

import { fieldOf, PURPOSES, SOFTWARE, SOFTWARE_FIELD } from '../../../platform/kind';
import type {
  Purpose,
  ToolKind,
  WizardElement,
  WizardLanguage,
  WizardMaking,
  WizardOption,
  WizardRecipe,
} from '../../../platform/kind';
import { GROUP } from '../../../loader/system';
import { present } from '../../../platform/present';

type Size = MessageInitShape<typeof SolutionSizeSchema>;
type Question = MessageInitShape<typeof WizardQuestionSchema>;
type Recipe = MessageInitShape<typeof RecipeSchema>;
type Element = MessageInitShape<typeof RecipeElementSchema>;
type Area = MessageInitShape<typeof RecipeAreaSchema>;
type Field = MessageInitShape<typeof WizardFieldSchema>;
type Tool = MessageInitShape<typeof WizardToolSchema>;

/* changes when anything in this file does */
export const WIZARD_VERSION = '2026.4-1';

/* What the wizard offers, made of the user portal's tools the first time it is asked for, never while the module loads
   (modularity analysis F5). */
const made = once(() => {
  /* the user portal's tools, as the entry point gave them (src/core/loader/set.ts) */
  const KINDS = userTools().kinds;
  const OFFERED = userTools().offered.flatMap(kind => (kind.offer ? [{ ...kind, offer: kind.offer }] : []));
  const WIZARD = userTools().wizard;

  /* the kinds an area takes: those it names, and those whose tools say they go in it (tool.ts, areas), and groups */
  const accepting = (area: string, ...named: string[]): string[] => [
    ...named,
    ...KINDS.filter(kind => (kind as ToolKind).areas?.includes(area)).map(kind => kind.name),
    GROUP,
  ];

  /* from small to large */
  const SIZES: Size[] = [
    {
      id: 'console',
      label: 'Console application',
      icon: 'terminal',
      scale: 1,
      field: SOFTWARE,
      about: 'A command-line tool or a job that runs and ends.',
      parts: ['One application', 'Its commands'],
      suggests: ['csharp', 'tests', 'docs'],
    },
    {
      id: 'web',
      label: 'Web application',
      icon: 'window',
      scale: 2,
      field: SOFTWARE,
      about: 'A site or a web app: its pages, the service behind them, and its data.',
      parts: ['A web client', 'One service', 'A database'],
      suggests: ['typescript', 'react', 'postgres', 'paas', 'tests', 'cicd', 'docs'],
    },
    {
      id: 'mobile',
      label: 'Mobile app',
      icon: 'phone',
      scale: 3,
      field: SOFTWARE,
      about: 'An app for phones and tablets, and the service it talks to.',
      parts: ['A mobile app', 'One service', 'A database'],
      suggests: ['typescript', 'reactnative', 'postgres', 'paas', 'tests', 'cicd'],
    },
    {
      id: 'service',
      label: 'Backend service',
      icon: 'server',
      scale: 4,
      field: SOFTWARE,
      about: 'An API or a worker without a user interface of its own.',
      parts: ['One service', 'Its API', 'A database'],
      suggests: ['csharp', 'postgres', 'kubernetes', 'tests', 'cicd', 'docs'],
    },
    {
      id: 'distributed',
      label: 'Distributed system',
      icon: 'org',
      scale: 5,
      field: SOFTWARE,
      about: 'Several services that talk through APIs and messages, each released by itself.',
      parts: ['A gateway', 'Services and workers', 'Messaging', 'Environments'],
      suggests: [
        'csharp',
        'typescript',
        'react',
        'postgres',
        'redis',
        'kafka',
        'kubernetes',
        'tests',
        'cicd',
        'environments',
        'docs',
      ],
    },
    {
      id: 'platform',
      label: 'Platform solution',
      icon: 'cloud',
      scale: 6,
      field: SOFTWARE,
      about: 'A whole solution on a platform as a service: data, AI, portals and delivery in one hierarchy.',
      parts: ['Data and a domain model', 'AI', 'Portals and apps', 'Managed services', 'Delivery'],
      suggests: [
        'csharp',
        'python',
        'typescript',
        'react',
        'postgres',
        'lakehouse',
        'kafka',
        'paas',
        'llm',
        'ml',
        'tests',
        'cicd',
        'environments',
        'docs',
        'validation',
      ],
    },
  ];

  const all: string[] = [];
  const options = (...rows: Array<[id: string, label: string, about: string]>): Question['options'] =>
    rows.map(([id, label, about]) => ({ id, label, about }));

  /* the languages of the tools in the build, in their order */
  const LANGUAGE_PARTS: readonly WizardLanguage[] = WIZARD.flatMap(part => part.languages ?? []).sort(
    (a, b) => a.at - b.at,
  );
  /* the options of a question that the tools in the build bring, in their order */
  const OPTIONS: readonly WizardOption[] = WIZARD.flatMap(part => part.options ?? []);
  const brought = (question: string): Question['options'] =>
    options(
      ...OPTIONS.filter(option => option.question === question)
        .sort((a, b) => a.at - b.at)
        .map((option): [string, string, string] => [option.id, option.label, option.about]),
    );
  const LANGUAGES = options(
    ...LANGUAGE_PARTS.map((language): [string, string, string] => [language.id, language.label, language.about]),
  );
  const WEB = brought('web');
  const MOBILE = brought('mobile');
  const DATA = brought('data');
  const MESSAGING = brought('messaging');
  const HOSTING = brought('hosting');
  const AI = brought('ai');
  /* knowledge management: one option for each of the ADP tools a team thinks with, as each tool offers itself
     (the offered of each tool.ts, as src/core/loader/packaged.ts orders them) */
  const KNOWLEDGE = options(
    ...OFFERED.map(({ offer }): [string, string, string] => [`km-${offer.id}`, offer.option, offer.about]),
  );
  const DELIVERY = brought('delivery');

  const QUESTIONS: Question[] = [
    {
      id: 'language',
      step: 'technology',
      title: 'Languages and runtimes',
      about: 'What the code is written in.',
      options: LANGUAGES,
      sizes: all,
      fields: [SOFTWARE],
    },
    {
      id: 'web',
      step: 'technology',
      title: 'Web front end',
      about: 'What the pages are built with.',
      options: WEB,
      sizes: ['web', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'mobile',
      step: 'technology',
      title: 'Mobile',
      about: 'What the app is built with.',
      options: MOBILE,
      sizes: ['mobile', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'data',
      step: 'technology',
      title: 'Data',
      about: 'Where the solution keeps what it knows.',
      options: DATA,
      sizes: ['web', 'mobile', 'service', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'messaging',
      step: 'technology',
      title: 'Messaging',
      about: 'How its parts tell each other what happened.',
      options: MESSAGING,
      sizes: ['service', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'hosting',
      step: 'technology',
      title: 'Hosting',
      about: 'Where it runs.',
      options: HOSTING,
      sizes: ['web', 'mobile', 'service', 'distributed', 'platform'],
      fields: [SOFTWARE],
    },
    {
      id: 'ai',
      step: 'technology',
      title: 'AI',
      about: 'What it uses models for.',
      options: AI,
      sizes: all,
      fields: [SOFTWARE],
    },
    {
      id: 'knowledge',
      step: 'technology',
      title: 'Knowledge management',
      about: 'What the team thinks, plans and decides with.',
      options: KNOWLEDGE,
      sizes: all,
      fields: [SOFTWARE],
    },
    {
      id: 'delivery',
      step: 'delivery',
      title: 'Delivery and quality',
      about: 'What the project needs beside its code.',
      options: DELIVERY,
      sizes: all,
      fields: [SOFTWARE],
    },
  ];

  /* the areas a new project gets, in the order it shows them; an area is only made when a recipe puts something in it */
  const AREAS: Area[] = [
    { name: 'Applications', icon: 'monitor', accepts: accepting('Applications') },
    { name: 'Services', icon: 'server', accepts: accepting('Services') },
    { name: 'Web', icon: 'globe', accepts: accepting('Web') },
    { name: 'Mobile', icon: 'phone', accepts: accepting('Mobile') },
    { name: 'Data', icon: 'database', accepts: accepting('Data') },
    { name: 'Messaging', icon: 'queue', accepts: accepting('Messaging') },
    { name: 'AI', icon: 'sparkle', accepts: accepting('AI') },
    { name: 'Analysis', icon: 'chart', accepts: accepting('Analysis') },
    { name: 'Platform', icon: 'cloud', accepts: accepting('Platform') },
    { name: 'Delivery', icon: 'rocket', accepts: accepting('Delivery') },
    { name: 'Quality', icon: 'shield', accepts: accepting('Quality') },
    { name: 'Knowledge management', icon: 'bulb', accepts: accepting('Knowledge management') },

    { name: 'Documentation', icon: 'book', accepts: accepting('Documentation') },
  ];

  /* elements */
  const item = (name: string, kind: string, file = ''): Element => ({ name, kind, file });
  /* a group of items of some kinds, which takes more of them */
  const group = (name: string, kinds: string[], children: Element[] = []): Element => ({
    name,
    kind: GROUP,
    accepts: [...kinds, GROUP],
    children,
  });
  const level = (name: string, kind: string, accepts: string[], children: Element[]): Element => ({
    name,
    kind,
    accepts,
    children,
  });
  const source = (language: WizardLanguage, name: string, file = language.named(name)): Element =>
    item(name, language.file, file);
  const sources = (language: WizardLanguage, name: string, files: string[] = []): Element =>
    group(
      name,
      [language.file],
      files.map(file => source(language, file)),
    );
  const code = (language: WizardLanguage, name: string, kind: string, children: Element[]): Element =>
    level(name, kind, [language.file, GROUP], children);

  const label = (id: string): string =>
    QUESTIONS.flatMap(question => question.options ?? []).find(option => option.id === id)?.label ?? id;
  const BACKED = ['web', 'mobile', 'service', 'distributed', 'platform'];
  const LARGE = ['distributed', 'platform'];
  /* the sizes that are asked about an option, among some: a recipe is not offered where what it needs cannot be chosen */
  const askedOf = (optionId: string, among: string[]): string[] => {
    const question = QUESTIONS.find(candidate =>
      present(candidate.options, 'candidate.options').some(option => option.id === optionId),
    );
    return question ? among.filter(size => !question.sizes?.length || question.sizes.includes(size)) : among;
  };
  const MAKING: WizardMaking = {
    all,
    backed: BACKED,
    large: LARGE,
    languages: LANGUAGE_PARTS,
    label,
    askedOf,
    item: item as WizardMaking['item'],
    group: group as WizardMaking['group'],
    level: level as WizardMaking['level'],
    source: source as WizardMaking['source'],
    sources: sources as WizardMaking['sources'],
    code: code as WizardMaking['code'],
  };

  /* A recipe as the build has it: where it names a kind whose tool is not in the build, that element is left out, with
     what it holds, and so is a kind it takes; a recipe that needs an option nobody offers is not offered at all, and one
     that is left with nothing either. What is left out is written down, for whoever wonders where it went. */
  const KIND_NAMES = new Set<string>(KINDS.map(kind => kind.name));
  const OFFERED_IDS = new Set(
    QUESTIONS.flatMap(question => (question.options ?? []).map(option => present(option.id, 'option.id'))),
  );
  function inBuild(recipe: WizardRecipe): Recipe | undefined {
    const left: string[] = [];
    const keep = (elements: readonly WizardElement[]): Element[] =>
      elements.flatMap(element => {
        if (!KIND_NAMES.has(element.kind) && element.kind !== GROUP) {
          left.push(element.kind);
          return [];
        }
        return [
          {
            name: element.name,
            kind: element.kind,
            file: element.file ?? '',
            ...(element.icon ? { icon: element.icon } : {}),
            ...(element.accepts
              ? { accepts: element.accepts.filter(kind => KIND_NAMES.has(kind) || kind === GROUP) }
              : {}),
            ...(element.children ? { children: keep(element.children) } : {}),
          },
        ];
      });
    if (recipe.needs.some(need => !OFFERED_IDS.has(need))) {
      return undefined;
    }
    const elements = keep(recipe.elements);
    if (left.length) {
      log.info('wizard', `The recipe ${recipe.id} leaves out ${[...new Set(left)].join(', ')}: no tool here is of it`);
    }
    if (!elements.length) {
      return undefined;
    }
    const { at: _at, ...rest } = recipe;
    return { ...rest, elements };
  }
  const BROUGHT: Recipe[] = WIZARD.flatMap(part => part.recipes?.(MAKING) ?? [])
    .sort((a, b) => a.at - b.at)
    .flatMap(recipe => inBuild(recipe) ?? []);

  /* knowledge management: each tool that was chosen brings one item to think with */
  const knowledge = OFFERED.map(({ name: kind, offer }): Recipe => ({
    id: 'knowledge-' + offer.id,
    name: offer.item,
    area: 'Knowledge management',
    sizes: all,
    needs: [`km-${offer.id}`],
    about: offer.itemAbout,
    elements: [item(offer.item, kind)],
  }));

  /* The tools a project can start with, each as it says itself (etalii.adp spec 127): every kind of the build whose
     tool says what it is for (discovery) and is of a field, but one whose items are kept inside another's file. What keeps one is an
     option, and that option brings a recipe of one item of its kind: the option and the recipe a tool to think with
     offers already (offer), and else `tool-<its folder>` for both, in the first area its kind says it goes in (areas)
     and, where it says none, in an area that is called as its field. */
  const DISCOVERIES = toolDiscoveries();
  const NOT_HERE = new Set(toolsNotHere());
  const fieldLabel = (field: string): string =>
    field === SOFTWARE
      ? SOFTWARE_FIELD.name
      : (Object.entries(PURPOSES).find(([purpose]) => fieldOf(purpose as Purpose) === field)?.[1].name ?? field);
  const TOOLS: Tool[] = [];
  const toolRecipes: Recipe[] = [];
  for (const kind of KINDS as readonly ToolKind[]) {
    const discovery = Object.hasOwn(DISCOVERIES, kind.called) ? DISCOVERIES[kind.called] : undefined;
    const field = discovery ? fieldOf(discovery.purpose) : undefined;
    if (!discovery || !field || kind.stored === '@') {
      continue;
    }
    if (TOOLS.some(tool => tool.id === kind.called)) {
      continue;
    }
    const offered = OFFERED.find(one => one.name === kind.name)?.offer;
    const own = `tool-${kind.called}`;
    TOOLS.push({
      id: kind.called,
      kind: kind.name,
      label: kind.label,
      about: discovery.about,
      keywords: [...discovery.keywords],
      field,
      icon: kind.icon,
      /* where the build puts its small picture, if its docs have one (scripts/tool-index.mjs) */
      picture: `${PACKAGES}/pictures/${kind.called}.webp`,
      usual: discovery.usual === true,
      here: !NOT_HERE.has(kind.called),
      option: offered ? `km-${offered.id}` : own,
      recipe: offered ? `knowledge-${offered.id}` : own,
    });
    if (!offered) {
      toolRecipes.push({
        id: own,
        name: kind.label,
        area: kind.areas?.find(name => AREAS.some(area => area.name === name)) ?? fieldLabel(field),
        sizes: all,
        needs: [own],
        about: discovery.about,
        elements: [item(kind.label, kind.name)],
      });
    }
  }
  /* the fields, in the order of the purposes; one no tool of the build is of is not there */
  const FIELDS: Field[] = [];
  for (const [purpose, said] of Object.entries(PURPOSES)) {
    const id = fieldOf(purpose as Purpose);
    const tools = TOOLS.filter(tool => tool.field === id).map(tool => present(tool.id, 'tool.id'));
    if (!id || !tools.length || FIELDS.some(field => field.id === id)) {
      continue;
    }
    const software = id === SOFTWARE;
    FIELDS.push({
      id,
      label: software ? SOFTWARE_FIELD.name : said.name,
      about: software ? SOFTWARE_FIELD.about : said.about,
      icon: software ? SOFTWARE_FIELD.icon : ((said as { readonly icon?: string }).icon ?? ''),
      tools,
      software,
    });
  }
  /* an area for each field that has none of today's, after them, which takes the kinds of its tools */
  for (const field of FIELDS) {
    const name = present(field.label, 'field.label');
    if (toolRecipes.some(recipe => recipe.area === name) && !AREAS.some(area => area.name === name)) {
      AREAS.push({
        name,
        icon: field.icon,
        accepts: accepting(
          name,
          ...TOOLS.filter(tool => tool.field === field.id).map(tool => present(tool.kind, 'tool.kind')),
        ),
      });
    }
  }

  const RECIPES: Recipe[] = [...BROUGHT, ...knowledge, ...toolRecipes];

  return { SIZES, QUESTIONS, AREAS, RECIPES, FIELDS, TOOLS };
});
export const sizes = (): Size[] => made().SIZES;
export const questions = (): Question[] => made().QUESTIONS;
export const areas = (): Area[] => made().AREAS;
export const recipes = (): Recipe[] => made().RECIPES;
export const fields = (): Field[] => made().FIELDS;
export const tools = (): Tool[] => made().TOOLS;
