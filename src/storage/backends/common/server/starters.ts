/* What a new item starts with, by its kind: the small document its tool has for it (tools-starter.ts in the folder of
   the tool). A kind without one starts with nothing, and its tool says so itself. */
import { STARTERS } from '../../../../tools/adp/tools-starters';
import type { KnowledgeTableDocument } from '../../../documents';
import { writeTable } from '../../../disk/table';
import { SETTINGS_FILE } from '../../../rules';
import { KINDS } from '../catalogue/kinds';

/* the kinds that are kept as an .adp of their own */
const OWN_ADP = new Set(KINDS.filter(kind => kind.storedSuffix === SETTINGS_FILE).map(kind => kind.name));

/* The text a new item of a kind starts with, when its tool has one. A kind that is kept as an .adp of its own starts
   with the text of that file, with the name it is given; its id and its kind are put in it where the item is kept,
   because only there it has them. */
export const starterOf = (kind: string, name: string): string | undefined =>
  !Object.hasOwn(STARTERS, kind)
    ? undefined
    : OWN_ADP.has(kind)
      ? writeTable({ header: [], id: '', name, kind: '' }, STARTERS[kind](name) as KnowledgeTableDocument)
      : JSON.stringify(STARTERS[kind](name));

/* a web page, by the name of its kind */
const PAGE = 'page';
/* What the storage in the page keeps of a new item: the starter of its kind, and nothing of a web page. A page nothing
   was written of shows as its seed says, as the showcase starts one with a header and an empty section, or else as a
   new page; its three files are written from that (files.ts). */
export const keptStarterOf = (kind: string, name: string): string | undefined =>
  kind === PAGE ? undefined : starterOf(kind, name);
