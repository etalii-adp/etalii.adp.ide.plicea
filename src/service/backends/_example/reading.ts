/* How a project that started from an example is read: the text of a document and of a file, from the files of the
   example and from the project as it is now. */
import type {
  FormDocument,
  FormField,
  OntologyDocument,
  PageDocument,
  PageSection,
  SchemaDocument,
} from '../../../storage/documents';
import { ViewMode } from '../../../storage/gen/adp/storage/v1/levels_pb';
import type { Item } from '../../../storage/gen/adp/storage/v1/solution_pb';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules';
import type { ProjectState, World } from '../common/server/core';
import { settingsText } from '../common/server/files';
import { childrenOf, kindOf, pathOf, startText } from '../common/server/project';
import type { Seed } from '../common/server/seed';
import { data } from './gen/data';
import { keptOf, readOf, textOf } from './kept';
import type { Around, Started } from './project';
import { at, fill } from './start';

const { workspace, pages, files } = data;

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
/* the components a page can use: the ones of the library, and the project's own */
export function library(state: ProjectState, start: Started): Pick<PageDocument, 'components' | 'from'> {
  const named = (name: string): Item | undefined => state.items.get(start.byName.get(name) ?? '');
  const from = named(pages.library.item);
  const own = named(pages.library.own.item);
  const of = (under: Item | undefined, kind: string): string[] =>
    under
      ? childrenOf(state, under)
          .filter(item => item.kind === kind)
          .map(item => item.name)
      : [];
  return {
    components: [...of(from, pages.library.kind), ...pages.library.more, ...of(own, pages.library.own.kind)],
    from: fill(pages.library.from, { ref: from?.link?.ref ?? '' }),
  };
}
function pageNow(text: string, state: ProjectState, start: Started): string {
  const page = JSON.parse(text) as PageDocument;
  return JSON.stringify({
    sections: page.sections.map((section): PageSection => {
      if (!section.component) return section;
      /* a section that is a component of the project is called what that item is called now, and is a section like
         any other when that item is gone */
      const item = state.items.get(section.component);
      if (item) return { ...section, name: item.name };
      const { component: _gone, ...rest } = section;
      return { ...rest, name: section.type ? pages.sections[section.type].name : rest.name };
    }),
    ...library(state, start),
    css: page.css,
  } satisfies PageDocument);
}
function ontologyNow(text: string, state: ProjectState): string {
  const model = JSON.parse(text) as OntologyDocument;
  return JSON.stringify({
    entities: Object.fromEntries(Object.entries(model.entities).filter(([id]) => state.items.has(id))),
    relations: model.relations.filter(([from, to]) => state.items.has(from) && state.items.has(to)),
  } satisfies OntologyDocument);
}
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
function schemaNow(text: string, state: ProjectState): string {
  const schema = JSON.parse(text) as SchemaDocument;
  return JSON.stringify({
    ...schema,
    usedBy: (schema.usedBy ?? []).filter(id => state.items.has(id)),
  } satisfies SchemaDocument);
}
function now(tool: string, text: string, state: ProjectState, start: Started): string {
  if (!text) return text;
  if (tool === 'page') return pageNow(text, state, start);
  if (tool === 'onto') return ontologyNow(text, state);
  if (tool === 'form') return formNow(text, state);
  if (tool === 'schema') return schemaNow(text, state);
  if (tool === 'kgraph' || tool === 'graphview' || tool === 'graphquery') return naming(text, 'link', state);
  if (tool === 'geomap') return naming(text, 'data', state);
  return text;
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
      return file === undefined ? unwritten(state, item, world) : now(kind.tool, readOf(kind, file), state, from);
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
