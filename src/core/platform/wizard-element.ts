import type { KindName } from './shapes';

/* What a tool brings to the New Project wizard (etalii.adp spec 110, FR-005), in the disk/wizard.ts of its
   folder: the technology options it is chosen by, the languages it names projects and files in, and the recipes it
   makes of the answers. Whatever is no tool's stays in the wizard itself: the sizes, the questions, the steps and the
   areas with their order and icons; which kinds an area takes, each kind says itself (areas). A recipe may name
   another tool's kinds beside its own; where that tool is not in the build, the elements of its kinds are left out of
   the recipe. */
export interface WizardElement {
  name: string;
  kind: KindName;
  /* its name on disk, where that is not made from its name */
  file?: string;
  icon?: string;
  /* the kinds it takes, where it is a level */
  accepts?: KindName[];
  children?: WizardElement[];
  /* what its file says, with the lines and words that depend on what was chosen (service/catalogue/templates.ts):
     the document of a folder that is kept as one, and else what a new item of its kind starts with */
  text?: string;
  /* the tools that are added to it, by their types without a version */
  tools?: readonly string[];
  /* what its builds leave behind in it, as git's patterns: the .gitignore of the project names it */
  ignores?: readonly string[];
}
/* a template: a folder of the texts a tool brings, which a recipe puts in a project as one element */
export interface WizardTemplate {
  /* its folder among the texts */
  from: string;
  name: string;
  /* the name of its folder in the project */
  folder: string;
  /* the kinds of its files and folders that their names do not say, and the tools added to them, by their paths; the
     template itself is '' */
  kinds?: Readonly<Record<string, KindName>>;
  tools?: Readonly<Record<string, readonly string[]>>;
  /* what its builds leave behind in it, as the patterns of a .gitignore: a folder as 'obj/' */
  ignores?: readonly string[];
}
