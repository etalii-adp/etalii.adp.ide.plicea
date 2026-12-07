/* What a new item starts with, by its kind: the small document its tool has for it (tools-starter.ts in the folder of
   the tool). A kind without one starts with nothing, and its tool says so itself. */
import { STARTERS } from '../../../../tools/adp/tools-starters';
import { writeDocument, type AdpDocument } from '../../../disk/document';
import { SETTINGS_FILE } from '../../../../storage/rules';
import { KINDS } from '../catalogue/kinds';

/* a starter that is a text, as a Markdown document's, is that text; any other is JSON */
const textOf = (starter: unknown): string => (typeof starter === 'string' ? starter : JSON.stringify(starter));

/* the kinds that are kept as an .adp of their own, with the type a file names each by */
const OWN_ADP = new Map(KINDS.filter(kind => kind.storedSuffix === SETTINGS_FILE).map(kind => [kind.name, kind.type]));

/* The text a new item of a kind starts with, when its tool has one. A kind that is kept as an .adp of its own starts
   with the text of that file, in the form of its kind and with the name it is given; its id is put in it where the
   item is kept, because only there it has one. */
export const starterOf = (kind: string, name: string): string | undefined =>
  !Object.hasOwn(STARTERS, kind)
    ? undefined
    : OWN_ADP.has(kind)
      ? writeDocument({ header: [], id: '', name, kind: OWN_ADP.get(kind)! }, STARTERS[kind](name) as AdpDocument)
      : textOf(STARTERS[kind](name));

/* a web page, by the name of its kind */
const PAGE = 'page';
/* What the storage in the page keeps of a new item: the starter of its kind, and nothing of a web page. A page nothing
   was written of shows as its seed says, as the showcase starts one with a header and an empty section, or else as a
   new page; its three files are written from that (files.ts). */
export const keptStarterOf = (kind: string, name: string): string | undefined =>
  kind === PAGE ? undefined : starterOf(kind, name);
