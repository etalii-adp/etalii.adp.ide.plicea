/* How a project that started from an example is read: the text of a document and of a file, from the files of the
   example and from the project as it is now. */
import type { FormDocument, FormField } from '../../../storage/documents';
import { ViewMode } from '../../../storage/gen/adp/storage/v1/levels_pb';
import type { Item } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules';
import type { ProjectState, World } from '../common/server/core';
import { settingsText } from '../common/server/files';
import { childrenOf, kindOf, pathOf, startText } from '../common/server/project';
import type { Seed } from '../common/server/seed';
import type { ExampleAsk, ExampleItem, ToolExample } from '../../../tools/service/example';
import { EXAMPLES } from '../../../tools/adp/service/tools-examples';
import { data } from './gen/data';
import { keptOf, readOf, textOf } from './kept';
import type { Around, Started } from './project';
import { at, fill } from './start';

const { workspace, files, tools } = data;

/* what an example is told beside its files; a link into the project's own repository can follow its branches and
   tags */
export const aroundOf = (refs: { name: string; kind: string }[], pages: Around['pages']): Around => ({
  inRepository: workspace.examples.inRepository,
  asOf: workspace.examples.asOf,
  refs: refs.filter(ref => ref.kind !== 'remote').map(ref => ref.name),
  ignored: workspace.examples.ignored,
  pages,
});

/* What a document of an example says of the project around it is read from the project as it is now, and not from its
   file: an item it names that is gone is no longer named, and an item it shows by its name is called what it is called
   now. Each of these takes the text a tool reads and gives it as the project has it at this moment. */
const there = (state: ProjectState, id: unknown): id is string => typeof id === 'string' && state.items.has(id);
/* a document with every item it names under a key left out where that item is gone */
export const naming = (text: string, key: string, state: ProjectState): string =>
  JSON.stringify(JSON.parse(text), (at, value: unknown) =>
    at === key && typeof value === 'string' ? (there(state, value) ? value : undefined) : value,
  );
function formNow(text: string, state: ProjectState): string {
  const form = JSON.parse(text) as FormDocument;
  return JSON.stringify({
    sections: form.sections.map(([title, fields]) => [
      title,
      fields.map((field): FormField =>
        field[1] === 'ref' ? [field[0], 'ref', field[2], there(state, field[3]) ? field[3] : ''] : field,
      ),
    ]),
  } satisfies FormDocument);
}

/* an item as a tool's example is told it */
const toldOf = (item: Item): ExampleItem => ({
  id: item.id,
  name: item.name,
  kind: item.kind,
  fresh: item.fresh,
  ...(item.link ? { ref: item.link.ref } : {}),
});
/* the type of a kind without its version, as the gatherers name it */
const bareType = (type: string): string => type.replace(/@.*$/, '');
/* what a tool provides to the example data, for the kind of an item */
export const exampleOf = (world: World, item: Item): ToolExample | undefined => {
  const type = bareType(kindOf(world, item).type);
  return Object.hasOwn(EXAMPLES, type) ? EXAMPLES[type] : undefined;
};
/* what the example data tells the tool of an item, of the project as it is now and of the example it started from */
export function askOf(state: ProjectState, item: Item, world: World, start: Started): ExampleAsk {
  const type = bareType(kindOf(world, item).type);
  const byId = (id: string): ExampleItem | undefined => {
    const one = state.items.get(id);
    return one && toldOf(one);
  };
  return {
    item: toldOf(item),
    data: tools[type],
    has: id => state.items.has(id),
    byId,
    named: name => byId(start.byName.get(name) ?? ''),
    childrenOf: id => {
      const under = state.items.get(id);
      return under ? childrenOf(state, under).map(toldOf) : [];
    },
    fill: (text, parts, html) => fill(text, parts, html),
    naming: (text, key) => naming(text, key, state),
  };
}
function now(text: string, state: ProjectState, item: Item, world: World, start: Started): string {
  if (!text) return text;
  if (kindOf(world, item).tool === 'form') return formNow(text, state);
  const example = exampleOf(world, item);
  return example?.now ? example.now(text, askOf(state, item, world, start)) : text;
}

/* what is said of a file that is no text, as the program says it */
const NOT_TEXT = 'It is not text: it does not read as UTF-8, or as UTF-16 with a byte order mark.';
/* the bytes of base64 */
const bytesOf = (base64: string): Uint8Array => Uint8Array.from(atob(base64), character => character.charCodeAt(0));

/* The text of a document and of a file of a project that started from an example, and its pictures. unwritten gives
   what an item starts with that the example does not hold, plain a file of such an item, and pictures the pictures of
   the examples, in base64 by their path from the folder of the examples. */
export function reading(
  from: Started,
  unwritten: (state: ProjectState, item: Item, world: World) => string,
  plain: Seed['file'],
  pictures: Record<string, string> = {},
): Pick<Seed, 'document' | 'file' | 'view' | 'picture'> {
  return {
    picture(path) {
      const base64 = pictures[`${from.path}/${path}`];
      return base64 === undefined ? undefined : bytesOf(base64);
    },
    document(state, item, world) {
      const kind = kindOf(world, item);
      const file = from.documents.get(item.id);
      return file === undefined ? unwritten(state, item, world) : now(readOf(kind, file), state, item, world, from);
    },
    file(state, owner, path, world) {
      const name = path.split('/').pop() ?? path;
      const holds = at(files.holds, name) ?? '';
      const syntax = /\.(cs|py|sql|tsx?|js|css|md)$/.test(name) ? '' : 'settings';
      if (name === SETTINGS_FILE) return { text: settingsText(world, state, owner, false), holds };
      if (name === USER_SETTINGS_FILE) return { text: settingsText(world, state, owner, true), holds };
      const kind = kindOf(world, owner);
      /* the file an item's document is kept in holds the document as it is now */
      if (kind.storedFiles[0] === path)
        return {
          text: textOf(
            keptOf(
              kind,
              state.documents.get(owner.id)?.text ?? startText(world, state, owner),
              id => state.items.get(id)?.name ?? '',
            ),
          ),
          holds,
          syntax,
        };
      const kept = from.files.get(owner.id)?.get(path);
      /* a picture is no text, as the program says of it */
      if (
        kept === '' &&
        pictures[`${from.path}${pathOf(world, state, owner).slice(state.kept.solution!.path.length)}/${path}`] !==
          undefined
      )
        return { text: '', holds, notText: NOT_TEXT, readOnly: true };
      if (kept !== undefined) return { text: textOf(kept), holds, syntax };
      /* what is on this computer and git ignores */
      const ignored = at(files.texts, name);
      if (ignored !== undefined) return { text: ignored, holds, syntax };
      return plain(state, owner, path, world);
    },
    view: owner => from.views.get(owner.id) ?? ViewMode.UNSPECIFIED,
  };
}
