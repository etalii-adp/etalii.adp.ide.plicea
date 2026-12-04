/* The calls of the Content store: the text of an item's stored form, the text of the files beside the items, and
   writing a document. */
import { Refused } from '../../../backend';
import { Content } from '../../../gen/adp/storage/v1/content_pb';
import { ChangeState } from '../../../gen/adp/storage/v1/git_pb';
import type { World } from './core';
import { startFile, writtenFiles } from './files';
import { documentOf, itemOf, mark, step, tellContent, tellGit, writable } from './project';
import { keepDocument } from './solution';

export function serveContent(world: World): void {
  world.on(Content.method.read, (state, request) => {
    return documentOf(world, state, itemOf(state, request.itemId));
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
      /* an item that is written to more files than one, as a web page, changed in the ones that hold another text
         now */
      const before = writtenFiles(world, state, item);
      const doc = keepDocument(state, item.id, request.text);
      const now = writtenFiles(world, state, item);
      const changed = [...now.keys()].filter(path => now.get(path) !== before.get(path));
      if (request.touchedId || !now.size)
        mark(world, state, request.touchedId ? itemOf(state, request.touchedId) : item);
      else if (changed.length) mark(world, state, item, ChangeState.MODIFIED, changed);
      tellContent(world, state, call, [doc]);
      tellGit(world, state, call);
      return {};
    });
  });
}
