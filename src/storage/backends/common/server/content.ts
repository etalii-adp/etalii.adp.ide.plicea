/* The calls of the Content store: the text of an item's stored form, the text of the files beside the items, and
   writing a document. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../backend';
import { Content, DocumentSchema } from '../../../gen/adp/storage/v1/content_pb';
import type { World } from './core';
import { startFile } from './files';
import { itemOf, mark, startText, step, tellContent, tellGit, writable } from './project';
import { keepDocument } from './solution';

export function serveContent(world: World): void {
  world.on(Content.method.read, (state, request) => {
    const item = itemOf(state, request.itemId);
    return (
      state.documents.get(item.id) ?? create(DocumentSchema, { itemId: item.id, text: startText(world, state, item) })
    );
  });

  world.on(Content.method.readFile, (state, request) => {
    return startFile(world, state, itemOf(state, request.ownerId), request.path);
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
    const at = state.documents.get(item.id)?.revision ?? 0;
    writable(state, item);
    if (request.baseRevision !== at)
      throw new Refused('conflict', `${item.name} was changed in the meantime. It shows as it is now.`);
    return step(world, state, call, `Edit ${item.name}`, () => {
      const doc = keepDocument(state, item.id, request.text);
      mark(world, state, request.touchedId ? itemOf(state, request.touchedId) : item);
      tellContent(world, state, call, [doc]);
      tellGit(world, state, call);
      return {};
    });
  });
}
