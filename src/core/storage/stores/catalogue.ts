/* The catalogue: the kinds of item the product knows, what each tool is called, the lists the tools offer a choice
   from, and the icons. It is the same whatever project is open. */
import { Catalogue, type RecipeElement } from '../gen/adp/storage/v1/catalogue_pb';
import type { Link } from '../link';
import { fits } from '../rules/names-and-paths';
import type { IconGroup, KindInfo, KindName, ToolName, ToolWord } from '../views';
import type {
  HostingServiceInfo,
  ProjectExampleInfo,
  RecipeAreaInfo,
  RecipeElementInfo,
  RecipeInfo,
  SolutionSizeInfo,
  WizardFieldInfo,
  WizardOptionInfo,
  WizardQuestionInfo,
  WizardToolInfo,
} from '../views/wizard';
import { drop } from '../../platform/drop';
import { namesIn } from '../../platform/fields';
import { present } from '../../platform/present';

/* the wizard as it was read: its questions and recipes still say which answers they are for */
interface Wizard {
  sizes: SolutionSizeInfo[];
  questions: Array<WizardQuestionInfo & { sizes: readonly string[] }>;
  recipes: Array<RecipeInfo & { sizes: readonly string[]; needs: readonly string[] }>;
  areas: RecipeAreaInfo[];
  fields: WizardFieldInfo[];
  tools: WizardToolInfo[];
  brief: string;
  briefKind: KindName | '';
  examples: ProjectExampleInfo[];
  hosting: HostingServiceInfo[];
}

export interface Icons {
  /* the drawing of each icon, by its name */
  readonly drawings: Readonly<Record<string, string>>;
  /* the icons a person picks from, by category and by domain */
  readonly general: readonly IconGroup[];
  readonly byDomain: readonly IconGroup[];
  readonly all: readonly IconGroup[];
  readonly count: number;
}

/* the names of the kinds something is kept by */
const namesOf = (by: Readonly<Record<KindName, unknown>>): KindName[] => namesIn(by);

/* What the product offers: its version, the kinds and what each takes, the tools and their settings. */
export class CatalogueStore {
  /* the version of the product, as its pages show it */
  product = '';
  readonly kinds: Record<KindName, KindInfo> = {};
  /* the kinds an item of a kind takes, where the kind decides it; and what a level takes that says nothing itself */
  readonly takes: Record<KindName, readonly KindName[]> = {};
  defaultAccepts: readonly KindName[] = [];
  readonly words: Partial<Record<ToolName, ToolWord>> = {};
  private readonly lists = new Map<string, readonly string[]>();
  icons: Icons = { drawings: {}, general: [], byDomain: [], all: [], count: 0 };
  private wizard: Wizard | null = null;

  private readonly link: Link;

  constructor(link: Link) {
    this.link = link;
  }

  async load(): Promise<void> {
    const snapshot = await this.link.call(Catalogue.method.read, {});
    this.product = snapshot.product;
    this.defaultAccepts = snapshot.defaultAccepts as KindName[];
    /* read again while a project is open, as when a tool was added or taken away while the program runs: a kind
       that is no longer there is gone here too */
    const there = new Set<string>(snapshot.kinds.map(kind => kind.name));
    for (const name of namesOf(this.kinds)) {
      if (!there.has(name)) {
        drop(this.kinds, name);
      }
    }
    for (const name of namesOf(this.takes)) {
      if (!there.has(name)) {
        drop(this.takes, name);
      }
    }
    for (const kind of snapshot.kinds) {
      const name = kind.name as KindName;
      this.kinds[name] = {
        name,
        label: kind.label,
        icon: kind.icon,
        colour: kind.colour,
        ...(kind.type ? { type: kind.type } : {}),
        stored: kind.storedInside ? '@' : kind.storedFiles.length ? kind.storedFiles : kind.storedSuffix || undefined,
        tool: (kind.tool || undefined) as ToolName | undefined,
        ...(kind.files ? { files: true } : {}),
        ...(kind.text ? { text: true } : {}),
        ...(kind.binary ? { binary: true } : {}),
        ...(kind.runs ? { runs: true } : {}),
        ...(kind.debugs.length ? { debugs: kind.debugs } : {}),
        ...(kind.outputs ? { outputs: true } : {}),
        ...(kind.inherits ? { inherits: true } : {}),
        ...(kind.adopts ? { adopts: true } : {}),
        ...(kind.alsoSuffixes.length ? { also: kind.alsoSuffixes } : {}),
        ...(kind.notes ? { notes: true } : {}),
        ...(kind.entryKeys.length
          ? {
              entryKeys: kind.entryKeys.map(one => ({
                key: one.key,
                choices: one.choices,
                ...(one.title ? { title: one.title } : {}),
              })),
            }
          : {}),
      };
      if (kind.takes.length) {
        this.takes[name] = kind.takes as KindName[];
      }
    }
    for (const [tool, word] of Object.entries(snapshot.words)) {
      this.words[tool as ToolName] = word as ToolWord;
    }
    for (const option of snapshot.options) {
      this.lists.set(option.name, option.options);
    }
  }
  async loadIcons(): Promise<void> {
    const i = await this.link.call(Catalogue.method.readIcons, {});
    const groups = (domain: boolean): IconGroup[] =>
      i.groups
        .filter(group => group.domain === domain)
        .map(group => [
          group.name,
          group.icons.map(icon => ({ name: icon.name, label: icon.label, keywords: icon.keywords })),
        ]);
    const general = groups(false);
    const byDomain = groups(true);
    this.icons = { drawings: i.drawings, general, byDomain, all: [...general, ...byDomain], count: i.count };
  }
  /* What the New Project wizard asks; read when the wizard opens, and once. */
  async loadWizard(): Promise<void> {
    if (this.wizard) {
      return;
    }
    const wizard = await this.link.call(Catalogue.method.readProjectWizard, {});
    const element = (raw: RecipeElement): RecipeElementInfo => ({
      name: raw.name,
      kind: raw.kind as KindName,
      icon: raw.icon,
      children: raw.children.map(element),
    });
    const count = (list: readonly RecipeElementInfo[]): number =>
      list.reduce((sum, entry) => sum + 1 + count(entry.children), 0);
    this.wizard = {
      sizes: wizard.sizes.map(size => ({
        id: size.id,
        label: size.label,
        about: size.about,
        icon: size.icon,
        scale: size.scale,
        parts: size.parts,
        suggests: size.suggests,
        field: size.field,
      })),
      questions: wizard.questions.map(question => ({
        id: question.id,
        title: question.title,
        about: question.about,
        step: question.step === 'delivery' ? 'delivery' : 'technology',
        options: question.options.map(option => ({ id: option.id, label: option.label, about: option.about })),
        sizes: question.sizes,
        fields: question.fields,
      })),
      recipes: wizard.recipes.map(recipe => {
        const elements = recipe.elements.map(element);
        return {
          id: recipe.id,
          name: recipe.name,
          about: recipe.about,
          area: recipe.area,
          elements,
          count: count(elements),
          sizes: recipe.sizes,
          needs: recipe.needs,
        };
      }),
      areas: wizard.areas.map(area => ({ name: area.name, icon: area.icon })),
      fields: wizard.fields.map(field => ({
        id: field.id,
        label: field.label,
        about: field.about,
        icon: field.icon,
        tools: field.tools,
        software: field.software,
      })),
      tools: wizard.tools.map(tool => ({
        id: tool.id,
        kind: tool.kind as KindName,
        label: tool.label,
        about: tool.about,
        keywords: tool.keywords,
        field: tool.field,
        icon: tool.icon,
        picture: tool.picture,
        usual: tool.usual,
        here: tool.here,
        option: tool.option,
        recipe: tool.recipe,
      })),
      brief: wizard.brief,
      briefKind: wizard.briefKind as KindName | '',
      examples: wizard.examples.map(example => ({
        id: example.id,
        name: example.name,
        about: example.about,
        icon: example.icon,
        parts: example.parts,
        branch: example.branch,
        summary: example.summary,
        field: example.field,
      })),
      hosting: wizard.hosting.map(service => ({
        id: service.id,
        name: service.name,
        asks: service.asks,
        address: service.address,
        newPage: service.newPage,
        tokenPage: service.tokenPage,
        username: service.username,
      })),
    };
  }
  get sizes(): readonly SolutionSizeInfo[] {
    return this.wizard?.sizes ?? [];
  }
  get areas(): readonly RecipeAreaInfo[] {
    return this.wizard?.areas ?? [];
  }
  /* every recipe, with the sizes it is offered for and the choices it needs */
  get recipes(): ReadonlyArray<RecipeInfo & { sizes: readonly string[]; needs: readonly string[] }> {
    return this.wizard?.recipes ?? [];
  }
  /* the examples a new project can be made as a copy of */
  get examples(): readonly ProjectExampleInfo[] {
    return this.wizard?.examples ?? [];
  }
  /* the fields of work a project can be for, and the tools a project can start with (etalii.adp spec 127) */
  get fields(): readonly WizardFieldInfo[] {
    return this.wizard?.fields ?? [];
  }
  get tools(): readonly WizardToolInfo[] {
    return this.wizard?.tools ?? [];
  }
  /* every choice of the questions, whatever they are asked for, each once */
  get choices(): readonly WizardOptionInfo[] {
    const once = new Map<string, WizardOptionInfo>();
    for (const option of (this.wizard?.questions ?? []).flatMap(question => question.options)) {
      if (!once.has(option.id)) {
        once.set(option.id, option);
      }
    }
    return [...once.values()];
  }
  /* the services a new project's repository can be set to go to (spec 106) */
  get hosting(): readonly HostingServiceInfo[] {
    return this.wizard?.hosting ?? [];
  }
  /* the name of the document a new project starts with */
  get brief(): string {
    return this.wizard?.brief ?? '';
  }
  /* the kind of the document a new project starts with */
  get briefKind(): KindName | '' {
    return this.wizard?.briefKind ?? '';
  }
  /* the questions that are asked for a size, and the recipes that are offered for a size and the options that were
     chosen */
  questionsFor(sizeId: string): readonly WizardQuestionInfo[] {
    return (this.wizard?.questions ?? []).filter(question => !question.sizes.length || question.sizes.includes(sizeId));
  }
  recipesFor(sizeId: string, optionIds: Iterable<string>): readonly RecipeInfo[] {
    const chosen = new Set(optionIds);
    return (this.wizard?.recipes ?? []).filter(recipe => fits(recipe, sizeId, chosen));
  }

  /* the names of the kinds a tool is for */
  kindsOf(tool: ToolName): KindName[] {
    return namesOf(this.kinds).filter(name => present(this.kinds[name], 'this.kinds[name]').tool === tool);
  }
  /* the kinds that are what is asked */
  kindsWhere(is: (kind: KindInfo) => boolean): KindName[] {
    return namesOf(this.kinds).filter(name => is(present(this.kinds[name], 'this.kinds[name]')));
  }
  /* a kind the catalogue does not know still shows, as a plain file */
  kind(name: KindName): KindInfo {
    return this.kinds[name] ?? { name, label: name, icon: 'file', colour: 'muted' };
  }
  /* one of the lists the tools offer a choice from, by its name */
  options(name: string): readonly string[] {
    return this.lists.get(name) ?? [];
  }
}
