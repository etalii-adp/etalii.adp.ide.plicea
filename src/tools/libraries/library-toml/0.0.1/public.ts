/* What other tools may use of the TOML library, on either side: a TOML text read as the tree of what it holds with where
   each part is written, and the splices that change it while everything else of the file stays as it was. */
export {
  booleanOf,
  nodeOf,
  placeIn,
  readToml,
  type Span,
  stringOf,
  stringsOf,
  type TomlDocument,
  type TomlEntry,
  type TomlFault,
  type TomlHeader,
  type TomlKind,
  type TomlNode,
  type TomlValue,
} from './toml';
export {
  tomlKey,
  tomlText,
  tomlTexts,
  withListed,
  withoutPath,
  withoutText,
  withTextFor,
  withValue,
} from './toml/writing';
