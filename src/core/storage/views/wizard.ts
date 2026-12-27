/* What the storage says to the New Project wizard and to who makes a project. */
import type { KindName } from './items';

/* What the New Project wizard asks, and the recipes it makes a project of. A size says how large the solution is; a
   question offers options; a recipe is a set of elements that go in one area of the hierarchy. */
export interface SolutionSizeInfo {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly icon: string;
  readonly scale: number;
  readonly parts: readonly string[];
  readonly suggests: readonly string[];
  /* the field of work it is a kind of */
  readonly field: string;
}
export interface WizardOptionInfo {
  readonly id: string;
  readonly label: string;
  readonly about: string;
}
export interface WizardQuestionInfo {
  readonly id: string;
  readonly title: string;
  readonly about: string;
  readonly step: 'technology' | 'delivery';
  readonly options: readonly WizardOptionInfo[];
  /* the fields of work it is asked for; none means every field */
  readonly fields: readonly string[];
}
export interface RecipeElementInfo {
  readonly name: string;
  readonly kind: KindName;
  readonly icon: string;
  readonly children: readonly RecipeElementInfo[];
}
export interface RecipeInfo {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly area: string;
  readonly elements: readonly RecipeElementInfo[];
  readonly count: number;
}
export interface RecipeAreaInfo {
  readonly name: string;
  readonly icon: string;
}
/* an example a new project can be made as a copy of: what it shows, the branch a copy is on, and what the list of
   projects says of a copy */
export interface ProjectExampleInfo {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly icon: string;
  readonly parts: readonly string[];
  readonly branch: string;
  readonly summary: string;
  /* the field of work it is of, or empty */
  readonly field: string;
}
/* A field of work a project can be for, and a tool a project can start with, each as the tools of the build say them
   (etalii.adp spec 127). A tool is kept by its option, which brings its recipe: one item of its kind. */
export interface WizardFieldInfo {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly icon: string;
  readonly tools: readonly string[];
  readonly software: boolean;
}
export interface WizardToolInfo {
  readonly id: string;
  readonly kind: KindName;
  readonly label: string;
  readonly about: string;
  readonly keywords: readonly string[];
  readonly field: string;
  readonly icon: string;
  readonly picture: string;
  readonly usual: boolean;
  readonly here: boolean;
  readonly option: string;
  readonly recipe: string;
}
/* A service that keeps repositories, as the wizard and Manage Remotes offer it (spec 106): what it asks, and the
   patterns of a remote's address, of its page for a new repository and of its page that makes a token, each with its
   fields between { and }. */
export interface HostingServiceInfo {
  readonly id: string;
  readonly name: string;
  readonly asks: readonly string[];
  readonly address: string;
  readonly newPage: string;
  readonly tokenPage: string;
  readonly username: string;
}
/* the answers of the wizard, as a project is made of them; with an example, the project is a copy of that and the
   other answers say nothing */
export interface ProjectAnswers {
  readonly name: string;
  readonly path?: string;
  readonly branch?: string;
  readonly sizeId: string;
  readonly optionIds: readonly string[];
  readonly recipeIds: readonly string[];
  readonly exampleId?: string;
  /* the workspace it is made in where no path is given; the person's first where none is named */
  readonly workspaceId?: string;
  /* where its repository goes, as origin; nothing for "Not now" (spec 106) */
  readonly remote?: string;
  /* true for a project with nothing in it: no kind, no choice, no recipe and no example beside it (spec 125) */
  readonly empty?: boolean;
}
