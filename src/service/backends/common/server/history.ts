/* The calls of the History store: the commands that changed a project, taking the last one back, and doing it again. */
import { Refused } from '../../../../storage/backend';
import { create } from '@bufbuild/protobuf';
import { ContentChangesSchema, DocumentSchema } from '../../../../storage/gen/adp/storage/v1/content_pb';
import { History } from '../../../../storage/gen/adp/storage/v1/history_pb';
import type { Call, ProjectState, World } from '../../../common/core';
import { tellSolution } from '../../../common/open-levels';
import {
  documentNow,
  historyOf,
  picture,
  startText,
  tellGit,
  tellHistory,
  tellLevels,
  tellStatus,
} from '../../../common/project';

/* puts a project back as a step holds it, and tells every store */
export function putBack(world: World, state: ProjectState, bytes: Uint8Array, call: Call): ProjectState {
  const before = [...state.items.values()];
  const written = [...state.documents.keys()];
  const next = world.restore(state, bytes);
  tellSolution(
    world,
    next,
    call,
    [...next.items.values()],
    before.filter(item => !next.items.has(item.id)),
  );
  tellLevels(world, next, call);
  next.kept.contentRevision++;
  /* a document that was written and is not any more reads as before it was written; it is told with the others, so
     nobody shows the text that was taken back while asking for the old one */
  const unwritten = written
    .filter(id => !next.documents.has(id) && next.items.has(id))
    .map(id => create(DocumentSchema, { itemId: id, text: startText(world, next, next.items.get(id)!) }));
  world.server.emit('Content', next.id, next.kept.contentRevision, call, ContentChangesSchema, {
    written: [...next.kept.documents, ...unwritten].map(doc => documentNow(world, next, doc)),
    allStale: true,
  });
  tellGit(world, next, call);
  tellStatus(world, next, call);
  world.stepped(next, call);
  return next;
}

export function serveHistory(world: World): void {
  world.on(History.method.read, state => historyOf(state));

  world.on(History.method.undo, (state, request, call) => {
    const last = state.steps.at(-1);
    if (!last) throw new Refused('nothing', 'There is nothing to undo.');
    if (request.entryId && last.entry.id !== request.entryId)
      throw new Refused(
        'later-changes',
        'That cannot be undone by itself any more: something else was changed after it. Undo takes back the last change first.',
      );
    state.steps.pop();
    last.after = picture(state);
    last.entry.undone = true;
    const next = putBack(world, state, last.before, call);
    next.undone.push(last);
    tellHistory(world, next, call);
    return { message: `Undid: ${last.entry.label}` };
  });

  world.on(History.method.redo, (state, _request, call) => {
    const last = state.undone.at(-1);
    if (!last?.after) throw new Refused('nothing', 'There is nothing to redo.');
    state.undone.pop();
    last.entry.undone = false;
    const next = putBack(world, state, last.after, call);
    next.steps.push(last);
    tellHistory(world, next, call);
    return { message: `Redid: ${last.entry.label}` };
  });
}
