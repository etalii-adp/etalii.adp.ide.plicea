/* What a module of the form of a project on disk may import (checks.mjs). */
import {
  DISK_CONTRACT,
  HTML_PARSER,
  HTML_READER,
  PLAIN_HELPERS,
  SYMBOLS,
  foundAt,
  importedIn,
  isForm,
  reachedBy,
  storage,
} from './checks-shared.mjs';

/* a module of the form, as an import names it: one of src/core/disk/, of a tool's disk/ folder, or its kind */
const FORM_MODULE =
  /^(src\/core\/disk\/[\w-]+|src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/(disk\/[\w-]+|tool|kind))$/;
/* the packages a form may use: the reader of YAML, and @etalii/lark, which parses a grammar of a tool's file and knows
   neither Node nor a page either */
const FORM = /^(\.\/[\w-]+|\.\.\/(rules|ids)|yaml|@etalii\/lark)$/;
/* what a tool declares of itself (its kind, and its starter in its disk/ folder) goes by the contracts of the catalogue
   (src/core/platform/kind.ts, formerly.ts, starting.ts and client/), the sets and the system tools (src/core/loader/set.ts, system.ts) and the shape of the tool's document (src/tools/<set>/<tool>/document.ts),
   which hold nothing of Node or of a page either */
const CATALOGUE =
  /^(src\/core\/platform\/(kind|kind\/wizard|formerly|starting|client\/[\w-]+)|src\/core\/loader\/(system|set|documents|entry-keys|client\/[\w-]+)|src\/tools\/(base\/library-designers\/[\w-]+\/document|(?:external\/github\/)?[\w-]+\/[\w-]+\/document))$/;
const SHAPES = /\bimport\s+type\s+\{[^}]*\}\s+from\s+'(\.\.\/)+(core\/)?(storage\/)?documents'/g;
/* the face of the IDE's hierarchy that the forms are written with (etalii.adp spec 116, part D), which re-exports the
   shapes of the documents as types alone */
const HIERARCHY_FORM = 'src/tools/ide/ide-hierarchy/disk/public.ts';

/* the modules the form goes by, as an import names them */
const FORM_GOES_BY = new Set([
  DISK_CONTRACT,
  storage + 'rules',
  storage + 'ids',
  /* the one way every id is made (a ShortGuid), with which a starter names what it holds */
  'src/core/platform/ids',
  /* the one order names are kept in where they are written */
  'src/core/platform/texts/order',
  /* the keys of a file that were spelled another way before, read as they are spelled now */
  'src/core/platform/texts/former-keys',
  /* the notes of a diagram, which its file holds */
  'src/core/platform/notes/notes',
  'src/core/platform/notes/notes-as-lines',
  ...PLAIN_HELPERS,
  /* how a failure that is of no use to anybody is written down (ADP-RUNTIME-006) */
  'src/core/log',
  SYMBOLS + 'colors',
  'src/core/platform/kind/symbols',
]);
/* what a module of the form may import: a package and a module of the form, or a module the form goes by */
function formMay(file, named) {
  if (!named.startsWith('.')) {
    /* the texts of a tool's own templates for the New Project wizard, which the build puts in it (folder-texts.mjs) */
    if (named === 'folder-texts:./templates') {
      return file.endsWith('/disk/wizard.ts');
    }
    return FORM.test(named) || (file === HTML_READER + '.ts' && named === HTML_PARSER);
  }
  const reached = reachedBy(file, named).replace(/\.ts$/, '');
  return (
    FORM_MODULE.test(reached) ||
    CATALOGUE.test(reached) ||
    FORM_GOES_BY.has(reached) ||
    reached.startsWith(storage + 'rules/') ||
    /* the shapes of the documents, types alone, which the IDE's hierarchy hands the forms (etalii.adp spec 116) */
    (file === HIERARCHY_FORM && reached === storage + 'documents')
  );
}
/* what a module of the form imports that it may not */
export function formIn({ file, text }) {
  if (!isForm(file) && file !== DISK_CONTRACT + '.ts') {
    return [];
  }
  return importedIn(text.replace(SHAPES, shape => shape.replace(/[^\n]/g, ' ')))
    .filter(({ named }) => !formMay(file, named))
    .map(({ index, named }) =>
      foundAt(file, text, index, `the form of a project on disk imports ${named}; it knows neither Node nor a page`),
    );
}
