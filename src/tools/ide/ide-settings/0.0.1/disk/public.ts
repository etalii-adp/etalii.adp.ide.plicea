/* What the form of a tool's documents on disk reads and writes the settings of an item with (etalii.adp spec 116,
   FR-012, part D): the sections and lines of a settings file, and the form of a document whose file is YAML. A tool's
   disk/ imports them here, of the IDE's settings, and never from the core, which keeps them in src/core/disk/settings.ts
   and src/core/disk/yaml-document.ts. */
export {
  SHARED_HEADER,
  USER_HEADER,
  type Read,
  Unreadable,
  fail,
  headerOf,
  pairsOf,
} from '../../../../../core/disk/pairs-of';
export { once, scalar, text, number, flag, list, iconColour } from '../../../../../core/disk/settings';
export { quickRootOf } from '../../../../../core/disk/quick-root-of';
export {
  readSettings,
  readUserSettings,
  plainOf,
  plainOfUser,
  quoted,
  word,
  writeSettings,
  writeUserSettings,
} from '../../../../../core/disk/write-settings';
export {
  SECTION_TYPES,
  type SectionKind,
  type SectionLine,
  type Settings,
} from '../../../../../core/platform/adp-file';
export { yamlForm } from '../../../../../core/disk/yaml-document';
