/* The catalogue of a real workspace (research R8): the kinds of the tools with one change. A kind that keeps a document
   opens in the code editor, as text, unless its tool reads and writes real files; a kind that is kept as the files of
   a folder opens as the contents of that folder, and each of its files as text. What is kept inside another's file
   does not show until the tool of that file is enabled. */
import { clone, create } from '@bufbuild/protobuf';
import { catalogue } from '../../common/catalogue';
import { shownFromText } from '../../common/catalogue/kinds';
import {
  CatalogueSnapshotSchema,
  KindSchema,
  type CatalogueSnapshot,
} from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { toolOf } from '../../../platform/kind';
import { FILE_TYPE } from '../../../loader/system';

/* The kinds whose tool shows here what their text holds, and changes nothing, are those that say so themselves
   (shownFromText in the tool.ts of their folder): their document is the JSON their tool reads, so it is drawn
   from the file as it is on disk, read-only, and its text is a way it shows in as well. What changes such an item is
   its text, in its file. */
export { shownFromText };
export const SHOWN_WORDS = 'Shown from its text here, read-only. Its file is changed as text.';

/* the tool that shows text, and the kind of a file that is of no other */
const TEXT = 'code';
const PLAIN_FILE = FILE_TYPE;

/** The catalogue of a workspace. `ownTools` leaves a kind that keeps a document in its own tool, where the service is
    told that the files it serves are examples (shared.ts, `parts.ownTools`). */
export function realCatalogue(all: CatalogueSnapshot = catalogue(), ownTools = false): CatalogueSnapshot {
  const inside = new Set(all.kinds.filter(kind => kind.storedInside).map(kind => kind.name));
  const kinds = all.kinds
    .filter(kind => !kind.storedInside)
    .map(kind => {
      const made = clone(KindSchema, kind);
      made.takes = kind.takes.filter(name => !inside.has(name));
      if (kind.files || shownFromText().has(kind.name)) {
        return made;
      }
      if (kind.storedFiles.length) {
        made.tool = '';
      }
      /* a file of no kind a tool here knows is shown as text where it is text */
      else if ((kind.tool && !ownTools) || toolOf(kind.type) === PLAIN_FILE) {
        made.tool = TEXT;
      }
      return made;
    });
  const tools = new Set(kinds.map(kind => kind.tool));
  return create(CatalogueSnapshotSchema, {
    version: all.version + '-files',
    product: all.product,
    kinds,
    words: Object.fromEntries(Object.entries(all.words).filter(([tool]) => tools.has(tool))),
    options: all.options,
    defaultAccepts: all.defaultAccepts,
  });
}
