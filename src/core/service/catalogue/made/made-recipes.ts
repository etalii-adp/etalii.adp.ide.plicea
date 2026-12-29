/* The areas and recipes of the New Project wizard, and the tools that each of them brings. */
import type { KindName } from '../../../platform/shapes';
import type { Area, Element, Field, Recipe, Tool } from '../wizard-shapes';
import { GROUP } from '../../../loader/system';
import { present } from '../../../platform/present';
import type { WizardElement } from '../../../platform/kind';
import { type ElementStart, startPlace } from './made-shared';
import { elementsOf } from '../templates';
import { log } from '../../../log';
import { toolDiscoveries, toolsNotHere } from '../../../loader/set';
import { PACKAGES } from '../../../loader/packaged';
import type { OffersMadeParts } from './made-offers';
import {
  PURPOSES,
  type Purpose,
  SOFTWARE,
  SOFTWARE_FIELD,
  type WizardLanguage,
  type WizardMaking,
  type WizardRecipe,
  fieldOf,
} from '../../../platform/kind/wizard';

/** What the rest of it takes of this. */
export interface RecipesMadeParts {
  readonly AREAS: Area[];
  readonly RECIPES: Recipe[];
  readonly FIELDS: Field[];
  readonly TOOLS: Tool[];
  readonly STARTS: Map<string, ElementStart>;
}

/** The areas and recipes of the New Project wizard, and the tools that each of them brings. */
export function recipesMade({
  accepting,
  QUESTIONS,
  WIZARD,
  all,
  LANGUAGE_PARTS,
  KINDS,
  OFFERED,
}: OffersMadeParts): RecipesMadeParts {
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
  const item = (name: string, kind: KindName, file = ''): Element => ({ name, kind, file });
  /* a group of items of some kinds, which takes more of them */
  const group = (name: string, kinds: KindName[], children: Element[] = []): Element => ({
    name,
    kind: GROUP,
    accepts: [...kinds, GROUP],
    children,
  });
  const level = (name: string, kind: KindName, accepts: KindName[], children: Element[]): Element => ({
    name,
    kind,
    /* it takes what it holds, whatever else it takes */
    accepts: [...new Set([...accepts, ...children.map(child => present(child.kind, 'child.kind'))])],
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
  const code = (language: WizardLanguage, name: string, kind: KindName, children: Element[]): Element =>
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
  /* The kind of a file of a template whose ending no kind of its own has. Where the tool that brings it is taken away it
     is the name of no kind, so that a recipe that needs it is not offered. */
  const OTHER = WIZARD.find(part => part.otherFile)?.otherFile ?? ('' as KindName);
  /* what the elements of the recipes start with, by where each is (startPlace) */
  const STARTS = new Map<string, ElementStart>();
  const MAKING: WizardMaking = {
    all,
    backed: BACKED,
    large: LARGE,
    languages: LANGUAGE_PARTS,
    label,
    askedOf,
    item: item as WizardMaking['item'],
    begun: (name, kind, document) => ({
      name,
      kind,
      text: typeof document === 'string' ? document : JSON.stringify(document),
    }),
    group: group as WizardMaking['group'],
    level: level as WizardMaking['level'],
    source: source as WizardMaking['source'],
    sources: sources as WizardMaking['sources'],
    code: code as WizardMaking['code'],
    template: (texts, template) => elementsOf(KINDS, OTHER, texts, template),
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
    const keep = (elements: readonly WizardElement[], at: string): Element[] =>
      elements.flatMap(element => {
        const place = startPlace(at, element.name);
        if (!KIND_NAMES.has(element.kind) && element.kind !== GROUP) {
          left.push(element.kind);
          return [];
        }
        if (element.text !== undefined || element.tools || element.ignores) {
          STARTS.set(place, { text: element.text, tools: element.tools ?? [], ignores: element.ignores ?? [] });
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
            ...(element.children ? { children: keep(element.children, place) } : {}),
          },
        ];
      });
    if (recipe.needs.some(need => !OFFERED_IDS.has(need))) {
      return undefined;
    }
    const elements = keep(recipe.elements, recipe.id);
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
  for (const kind of KINDS) {
    const discovery = Object.hasOwn(DISCOVERIES, kind.name) ? DISCOVERIES[kind.name] : undefined;
    const field = discovery ? fieldOf(discovery.purpose) : undefined;
    if (!discovery || !field || kind.stored === '@') {
      continue;
    }
    if (TOOLS.some(tool => tool.id === kind.name)) {
      continue;
    }
    const offered = OFFERED.find(one => one.name === kind.name)?.offer;
    const own = `tool-${kind.name}`;
    TOOLS.push({
      id: kind.name,
      kind: kind.name,
      label: kind.label,
      about: discovery.about,
      keywords: [...discovery.keywords],
      field,
      icon: kind.icon,
      /* where the build puts its small picture, if its docs have one (scripts/tool-index.mjs) */
      picture: `${PACKAGES}/pictures/${kind.name}.webp`,
      usual: discovery.usual === true,
      here: !NOT_HERE.has(kind.name),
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
        ...(field.icon === undefined ? {} : { icon: field.icon }),
        accepts: accepting(
          name,
          ...TOOLS.filter(tool => tool.field === field.id).map(tool => present(tool.kind, 'tool.kind') as KindName),
        ),
      });
    }
  }
  const RECIPES: Recipe[] = [...BROUGHT, ...knowledge, ...toolRecipes];
  /* an area takes more of what its recipes put there */
  for (const area of AREAS) {
    const put = RECIPES.filter(recipe => recipe.area === area.name).flatMap(recipe => recipe.elements ?? []);
    area.accepts = [
      ...new Set([...(area.accepts ?? []), ...put.map(element => present(element.kind, 'element.kind'))]),
    ];
  }
  return { AREAS, RECIPES, FIELDS, TOOLS, STARTS };
}
