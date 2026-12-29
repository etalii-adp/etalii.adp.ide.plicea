/* What a tool says of itself to the New Project wizard. */
import type { KindName } from '../shapes';
import type { WizardElement, WizardTemplate } from '../wizard-element';

/* What a person wants to do with a tool, in the order Settings > Tools groups the tools by it in its Structured view: what
   each is called and what it is about. */
export const PURPOSES = {
  think: {
    name: 'Think and decide',
    about: 'Explore ideas, causes, plans and choices in a picture.',
    field: 'think',
    icon: 'bulb',
  },
  specify: {
    name: 'Specify and plan',
    about: 'Say what has to be made, and keep track of it.',
    field: 'specify',
    icon: 'checkbox',
  },
  write: {
    name: 'Write and read',
    about: 'Documents, pages and what you keep to read.',
    field: 'write',
    icon: 'text-memo',
  },
  data: {
    name: 'Data and knowledge',
    about: 'Describe, connect, question and show what is known.',
    field: 'data',
    icon: 'table',
  },
  map: { name: 'Maps and places', about: 'Everything that has a place on a map.', field: 'map', icon: 'globe' },
  code: { name: 'Code', about: 'Solutions, projects, source files and their tests.', field: 'software', icon: 'code' },
  app: {
    name: 'Apps and websites',
    about: 'What people see and use: pages, components and apps.',
    field: 'software',
    icon: 'window',
  },
  ai: { name: 'AI and agents', about: 'Models, prompts and what agents do.', field: 'ai', icon: 'sparkle' },
  run: {
    name: 'Services and releases',
    about: 'Where a solution runs, and how it gets there.',
    field: 'software',
    icon: 'server',
  },
  science: {
    name: 'Science and music',
    about: 'Formulas, molecules, notebooks and scores.',
    field: 'science',
    icon: 'beaker',
  },
  together: { name: 'Work together', about: 'Share the work with others, and keep its history.' },
  parts: { name: 'Libraries', about: 'Parts other tools are made of. You do not use them by themselves.' },
} as const satisfies Readonly<
  Record<string, { readonly name: string; readonly about: string; readonly field?: string; readonly icon?: string }>
>;

/* The fields of work a project can be for, as the New Project wizard offers them (etalii.adp spec 127): each purpose
   says the field it is of (field), and a purpose that says none is no field, as nobody starts a project to use a
   library. A purpose is its own field, but the three about software, which are one: what that one is called is said
   here, because no purpose is called so. */
export const SOFTWARE = 'software';

export const SOFTWARE_FIELD = {
  name: 'Software',
  about: 'Applications, websites and services, from one program to a whole platform.',
  icon: 'code',
} as const;

/** The field a purpose is of, or nothing where it is of none. */
export const fieldOf = (purpose: Purpose): string | undefined =>
  (PURPOSES[purpose] as { readonly field?: string }).field;

export type Purpose = keyof typeof PURPOSES;

export interface WizardRecipe {
  id: string;
  name: string;
  about: string;
  /* the area of the hierarchy its elements go in, by name */
  area: string;
  /* the sizes it is for; none means every size */
  sizes: string[];
  /* the options that all have to be chosen for it to be offered */
  needs: string[];
  elements: WizardElement[];
  /* where it stands among the recipes of its area */
  at: number;
}

/* an option of one of the wizard's questions (by the question's id), which a tool brings */
export interface WizardOption {
  question: string;
  id: string;
  label: string;
  about: string;
  /* where it stands among the options of its question */
  at: number;
}

/* how projects and files of a language are named, and which kinds they are of: the option of the question on
   languages it is chosen by, and the kinds of a console application, of a project and of a file of it */
export interface WizardLanguage {
  id: string;
  label: string;
  about: string;
  short: string;
  console: string;
  project: KindName;
  file: KindName;
  main: string;
  named: (words: string) => string;
  /* the port its service listens at, so that those of two languages run beside each other */
  port: number;
  /* its console application, its service with an API and its worker: projects that run as they are */
  texts: Readonly<Record<string, string>>;
  templates: Readonly<Record<'console' | 'service' | 'worker', WizardTemplate>>;
  /* where it stands among the languages */
  at: number;
}

/* what a tool's recipes are made with: the sizes, the languages of the build, the label of an option and the sizes
   an option is asked about among some, and the shapes of elements */
export interface WizardMaking {
  all: string[];
  backed: string[];
  large: string[];
  languages: readonly WizardLanguage[];
  label: (optionId: string) => string;
  askedOf: (optionId: string, among: string[]) => string[];
  item: (name: string, kind: KindName, file?: string) => WizardElement;
  /* an item with what is in it: the text of its file, or the document its tool reads as JSON */
  begun: (name: string, kind: KindName, document: string | object) => WizardElement;
  /* a group of items of some kinds, which takes more of them */
  group: (name: string, kinds: KindName[], children?: WizardElement[]) => WizardElement;
  level: (name: string, kind: KindName, accepts: KindName[], children: WizardElement[]) => WizardElement;
  /* a file of a language, a group of them, and a level of code in a language that takes its files and groups */
  source: (language: WizardLanguage, name: string, file?: string) => WizardElement;
  sources: (language: WizardLanguage, name: string, files?: string[]) => WizardElement;
  code: (language: WizardLanguage, name: string, kind: KindName, children: WizardElement[]) => WizardElement;
  /* the element of a template and all it holds */
  template: (texts: Readonly<Record<string, string>>, template: WizardTemplate) => WizardElement;
}

export interface WizardPart {
  /* the kind of a file of a template whose ending no kind has, by its name; one tool brings it */
  otherFile?: KindName;
  options?: readonly WizardOption[];
  languages?: readonly WizardLanguage[];
  recipes?: (making: WizardMaking) => WizardRecipe[];
}
