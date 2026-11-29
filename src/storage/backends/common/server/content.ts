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
  const { server } = world;

  server.on(Content.method.read, request => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    return (
      state.documents.get(item.id) ?? create(DocumentSchema, { itemId: item.id, text: startText(world, state, item) })
    );
  });

  server.on(Content.method.readFile, request => {
    const state = world.project(request.projectId);
    return startFile(world, state, itemOf(state, request.ownerId), request.path);
  });

  server.on(Content.method.write, (request, call) => {
    const state = world.project(request.projectId);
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
