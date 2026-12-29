/* What a new item starts with, by its kind, as its tool has it (disk/starter.ts in the folder of the tool): where a
   person adds it, a small document that shows what the tool is for (newExampleFile), and where the agent adds it, to
   fill it itself, the structure of the document with no items in it (newEmptyFile). A kind without one starts with
   nothing, and its tool says so itself. */
import { once, userTools } from '../../loader/set';
import { writeDocument, type AdpDocument } from '../../loader/documents';
import { isOwnAdp } from '../../storage/rules/names-and-paths';
import { kinds } from '../catalogue/kinds';
import type { NewFolder } from '../../platform/kind';
import { present } from '../../platform/present';

/* a starter that is a text, as a Markdown document's, is that text; any other is JSON */
const textOf = (starter: unknown): string => (typeof starter === 'string' ? starter : JSON.stringify(starter));

/* the kinds that are kept as an .adp of their own, with the type a file names each by */
/* what a new item starts with, by its kind, as the entry point's tools say */
const STARTERS = () => userTools().starters;
const OWN_ADP = once(
  () =>
    new Map(
      kinds()
        .filter(isOwnAdp)
        .map(kind => [kind.name, kind.type]),
    ),
);

/* The text a new item of a kind starts with, when its tool has one: the empty one where the agent adds it (empty), the
   example otherwise. A kind that is kept as an .adp of its own starts with the text of that file, in the form of its
   kind and with the name it is given; its id is put in it where the item is kept, because only there it has one. */
export const starterOf = (kind: string, name: string, empty = false): string | undefined => {
  if (!Object.hasOwn(STARTERS(), kind)) {
    return undefined;
  }
  const starter = present(STARTERS()[kind], 'STARTERS()[kind]');
  const started = empty ? starter.newEmptyFile(name) : starter.newExampleFile(name);
  return begunAs(kind, name, textOf(started));
};
/** The text a new item starts with, from a text or a document as JSON: that of an .adp of its own, where its kind is kept
    as one, which says what the item is. */
export function begunAs(kind: string, name: string, text: string): string {
  const type = OWN_ADP().get(kind);
  return type ? writeDocument({ header: [], id: '', name, kind: type }, JSON.parse(text) as AdpDocument) : text;
}

/** What the folder of a new item of a kind that is a level starts with, where its tool says it. */
export function newFolderOf(kind: string, name: string, empty = false): NewFolder | undefined {
  const all = userTools().newFolders ?? {};
  return Object.hasOwn(all, kind) ? present(all[kind], 'all[kind]')(name, empty ? 'agent' : 'person') : undefined;
}

/* What the wizard's plan gives a new item: the starter of its kind, and nothing for a kind that is kept as the files of a
   folder in a form of its tool's own, as a web page, whose files are written from that form as those of a new one. */
export const keptStarterOf = (kind: string, name: string): string | undefined =>
  Object.hasOwn(userTools().folders, kind) ? undefined : starterOf(kind, name);
