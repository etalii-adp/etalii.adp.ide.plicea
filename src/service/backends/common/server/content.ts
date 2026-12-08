/* The calls of the Content store: the text of an item's stored form, the text of the files beside the items, and
   writing a document, or several as one command. */
import { Refused } from '../../../../storage/backend';
import { Content, type Document } from '../../../../storage/gen/adp/storage/v1/content_pb';
import { ChangeState } from '../../../../storage/gen/adp/storage/v1/git_pb';
import type { Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import type { ProjectState, World } from '../../../common/core';
import { startFile, writtenFiles } from './files';
import {
  documentOf,
  exampleOf,
  itemOf,
  mark,
  parentOf,
  pathOf,
  sealHistory,
  step,
  tellContent,
  tellGit,
  writable,
} from '../../../common/project';
import { pictureOf, picturePath } from '../../../../storage/pictures';
import { keepDocument } from './solution';

export function serveContent(world: World): void {
  world.on(Content.method.read, (state, request) => {
    return documentOf(world, state, itemOf(state, request.itemId));
  });

  world.on(Content.method.readFile, (state, request) => {
    return startFile(world, state, itemOf(state, request.ownerId), request.path);
  });

  /* A picture a document shows that is a file of the project (spec 107): what the files the project started from hold,
     where they hold one; this storage keeps no other file that is no text. */
  world.on(Content.method.readPicture, (state, request) => {
    const item = itemOf(state, request.itemId);
    /* the folder the document is in: a level's own, where it is kept in its folder */
    const folder = item.container ? item : parentOf(state, item);
    const root = pathOf(world, state, itemOf(state, state.kept.solution!.rootId));
    const at = folder ? pathOf(world, state, folder) : root;
    if (at !== root && !at.startsWith(root + '/'))
      throw new Refused('outside', `${request.path} is no picture of the project.`);
    const path = picturePath(at.slice(root.length + 1), request.path);
    const from = state.kept.made ? exampleOf(world, state) : world.seed;
    const bytes = from?.picture?.(path);
    if (!bytes) throw new Refused('gone', `${path} is not there.`);
    return pictureOf(path, bytes);
  });

  /* a file beside the items is made from the items here: it is changed through them, and never as text */
  world.on(Content.method.writeFile, (state, request) => {
    itemOf(state, request.ownerId);
    throw new Refused(
      'read-only',
      `${request.path} is written from the items of the project, and is changed through them.`,
    );
  });

  /* this storage counts revisions and gives no version, so the version a writer names is not looked at */
  world.on(Content.method.write, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    writable(state, item);
    current(state, item, request.baseRevision);
    /* A write for a collaboration is kept as no step (spec 102, research R8). The history in the page takes the whole
       project back to a picture, which would take the shared document back with it, so the steps before it can no
       longer be taken back either, as after a commit. */
    if (request.collaborated) {
      tellContent(world, state, call, [keep(world, state, item, request.text, request.touchedId)]);
      tellGit(world, state, call);
      sealHistory(world, state, call);
      return {};
    }
    return step(world, state, call, `Edit ${item.name}`, () => {
      tellContent(world, state, call, [keep(world, state, item, request.text, request.touchedId)]);
      tellGit(world, state, call);
      return {};
    });
  });

  /* Several documents as one command (spec 098, research R9): every one of them is looked at before any is kept, so
     that what is refused leaves all of them as they were, and the step that keeps them is one of the history. */
  world.on(Content.method.writeSeveral, (state, request, call) => {
    const items = request.documents.map(document => itemOf(state, document.itemId));
    if (new Set(items.map(item => item.id)).size !== items.length)
      throw new Refused('invalid', 'A document is written once in a command.');
    for (const [at, item] of items.entries()) {
      writable(state, item);
      current(state, item, request.documents[at].baseRevision);
    }
    const versions = items.map(() => '');
    if (!items.length) return { versions };
    const label = request.label || `Edit ${items.map(item => item.name).join(', ')}`;
    return step(world, state, call, label, () => {
      const written = items.map((item, at) => keep(world, state, item, request.documents[at].text));
      tellContent(world, state, call, written);
      tellGit(world, state, call);
      return { versions };
    });
  });
}

/* refuses a write that was made on a document that is no longer the one that is kept */
function current(state: ProjectState, item: Item, base: number): void {
  if (base !== (state.documents.get(item.id)?.revision ?? 0))
    throw new Refused('conflict', `${item.name} was changed in the meantime. It shows as it is now.`);
}

/* keeps the text of an item's document and marks what changed by it, and gives the document back to be told about */
function keep(world: World, state: ProjectState, item: Item, text: string, touchedId = ''): Document {
  /* an item that is written to more files than one, as a web page, changed in the ones that hold another text now */
  const before = writtenFiles(world, state, item);
  const doc = keepDocument(state, item.id, text);
  const now = writtenFiles(world, state, item);
  const changed = [...now.keys()].filter(path => now.get(path) !== before.get(path));
  if (touchedId || !now.size) mark(world, state, touchedId ? itemOf(state, touchedId) : item);
  else if (changed.length) mark(world, state, item, ChangeState.MODIFIED, changed);
  return doc;
}
