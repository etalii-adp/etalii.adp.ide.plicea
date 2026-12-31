/* The catalogue every backend in this page serves: the kinds, the words and the icons of the product. It is the same
   whatever project is open, so it is here once and not in the data of a project. */
import { VERSION as RELEASE } from '../version';
import { create } from '@bufbuild/protobuf';
import {
  CatalogueSnapshotSchema,
  IconsSnapshotSchema,
  ProjectWizardSchema,
  type CatalogueSnapshot,
  type IconsSnapshot,
  type ProjectWizard,
} from '../../storage/gen/adp/storage/v1/catalogue_pb';
import { iconLibrary } from '../../platform/kind/symbols';
import { BRIEF, briefKind, defaultAccepts, kinds, options, words } from './kinds';
import { areas, fields, questions, recipes, sizes, tools } from './wizard';
import { WIZARD_VERSION } from './wizard-shapes';
import { hosting } from '../example/gen/hosting';

/* changes when anything in this folder does */
const VERSION = '2026.3-6';

export const catalogue = (): CatalogueSnapshot =>
  create(CatalogueSnapshotSchema, {
    version: VERSION,
    product: RELEASE,
    kinds: kinds(),
    words: words(),
    defaultAccepts: defaultAccepts(),
    options: Object.entries(options()).map(([name, list]) => ({ name, options: list })),
  });

/* the icon set is the symbols' of the IDE, handed to the core where the service starts (icons-given.ts) */
export const icons = (): IconsSnapshot => {
  const library = iconLibrary();
  return create(IconsSnapshotSchema, {
    version: VERSION,
    drawings: library.drawings,
    count: library.count,
    groups: library.groups.map(([name, list], i) => ({
      name,
      domain: i >= library.general,
      icons: list.map(choice => ({ name: choice.name, label: choice.label, keywords: choice.keywords })),
    })),
  });
};

export const projectWizard = (): ProjectWizard =>
  create(ProjectWizardSchema, {
    version: WIZARD_VERSION,
    sizes: sizes(),
    questions: questions(),
    recipes: recipes(),
    areas: areas(),
    fields: fields(),
    tools: tools(),
    brief: BRIEF,
    briefKind: briefKind(),
    hosting: hosting.map(service => ({
      id: service.id,
      name: service.name,
      asks: service.asks,
      address: service.address,
      newPage: service.new,
      tokenPage: service.token,
      username: service.username,
    })),
  });
