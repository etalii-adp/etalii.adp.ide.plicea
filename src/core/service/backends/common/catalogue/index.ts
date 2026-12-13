/* The catalogue every backend in this page serves: the kinds, the words and the icons of the product. It is the same
   whatever project is open, so it is here once and not in the data of a project. */
import { VERSION as RELEASE } from '../../../version';
import { create } from '@bufbuild/protobuf';
import {
  CatalogueSnapshotSchema,
  IconsSnapshotSchema,
  ProjectWizardSchema,
  type CatalogueSnapshot,
  type IconsSnapshot,
  type ProjectWizard,
} from '../../../../storage/gen/adp/storage/v1/catalogue_pb';
import { ICON_COUNT, ICONSET, GENERAL, libraryIcons } from '../../../../../tools/ide/ide-symbols/service/icon-library';
import { BRIEF, briefKind, defaultAccepts, kinds, options, words } from './kinds';
import { areas, questions, recipes, sizes, WIZARD_VERSION } from './wizard';
import { hosting } from '../../../example/gen/hosting';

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

export const icons = (): IconsSnapshot =>
  create(IconsSnapshotSchema, {
    version: VERSION,
    drawings: libraryIcons,
    count: ICON_COUNT,
    groups: ICONSET.map(([name, list], i) => ({
      name,
      domain: i >= GENERAL.length,
      icons: list.map(choice => ({ name: choice.name, label: choice.label, keywords: choice.keywords })),
    })),
  });

export const projectWizard = (): ProjectWizard =>
  create(ProjectWizardSchema, {
    version: WIZARD_VERSION,
    sizes: sizes(),
    questions: questions(),
    recipes: recipes(),
    areas: areas(),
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
