/* What the form of a tool's documents on disk reads and writes the settings of an item with (etalii.adp spec 116,
   FR-012, part D): the sections and lines of a settings file, and the form of a document whose file is YAML. A tool's
   disk/ imports them here, of the IDE's settings, and never from the core, which keeps them in src/core/disk/settings.ts
   and src/core/disk/yaml-document.ts. */
export * from '../../../../../core/disk/settings';
export {
  SECTION_TYPES,
  type SectionKind,
  type SectionLine,
  type Settings,
} from '../../../../../core/platform/adp-file';
export * from '../../../../../core/disk/yaml-document';
