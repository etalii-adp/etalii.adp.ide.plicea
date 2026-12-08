/* The calls of the Levels store: how each level shows, the layout of its canvas, and the notes on it. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../../storage/backend';
import type { Item } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import { FlowSchema } from '../../../../storage/gen/adp/storage/v1/solution_pb';
import { Levels, NoteSchema, PlaceSchema, ViewMode, type Note } from '../../../../storage/gen/adp/storage/v1/levels_pb';
import { newShortGuid } from '../../../../storage/ids';
import type { Call, ProjectState, World } from '../../../common/core';
import { tellSolution } from '../../../common/open-levels';
import { flowsAfter } from '../../../common/flows';
import { boxOf, changeOf, colourOf, FIRST_COLOUR, textOf } from '../../../common/notes';
import {
  itemOf,
  levelOf,
  linkOf,
  mark,
  parentOf,
  step,
  tellContent,
  tellGit,
  tellLevels,
  viewOf,
} from '../../../common/project';

/* the level a note is on: one that holds items, and is not read from another repository */
function noteLevel(state: ProjectState, id: string): Item {
  const item = itemOf(state, id);
  const from = linkOf(state, item);
  if (!item.container) throw new Refused('invalid', `${item.name} has no canvas.`);
  if (from) throw new Refused('read-only', `Read-only, from ${from.name} @ ${from.link!.ref}`);
  return item;
}
function noteOf(state: ProjectState, item: Item, id: string): Note {
  const note = levelOf(state, item.id)?.notes.find(note => note.id === id);
  if (!note) throw new Refused('gone', 'That note is no longer there.');
  return note;
}

export function serveLevels(world: World): void {
  /* a change to the notes of a level is a change to its .adp file, and can be taken back */
  const noted = <T>(state: ProjectState, item: Item, call: Call, label: string, run: () => T): T =>
    step(world, state, call, label, () => {
      const result = run();
      mark(world, state, item);
      tellLevels(world, state, call);
      tellGit(world, state, call);
      tellContent(world, state, call);
      return result;
    });

  world.on(Levels.method.read, state => state.kept.levels!);

  /* sets how a level and everything under it is shown; a level that shows as its parent does keeps no setting of its
     own */
  world.on(Levels.method.setView, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    const parent = parentOf(state, item);
    const level = levelOf(state, item.id, true)!;
    level.view =
      (parent && viewOf(state, parent) === request.view) || (!parent && request.view === ViewMode.LOGICAL)
        ? ViewMode.UNSPECIFIED
        : request.view;
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {
      message: `${item.name} now shows as ${request.view === ViewMode.FILES ? 'File System' : 'Logical Structure'}. Saved in its .user.adp`,
    };
  });

  world.on(Levels.method.setShowAll, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    levelOf(state, item.id, true)!.showAll = request.showAll;
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {};
  });

  world.on(Levels.method.setLayout, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    levelOf(state, item.id, true)!.ownLayout = request.places.map(place => create(PlaceSchema, place));
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {};
  });

  world.on(Levels.method.resetLayout, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    const level = levelOf(state, item.id);
    if (level?.ownLayout.length) {
      level.ownLayout = [];
      tellLevels(world, state, call);
      tellContent(world, state, call);
    }
    return {};
  });

  /* the user's own layout becomes the shared one, kept in the level's .adp file, and the own one is gone */
  world.on(Levels.method.shareLayout, (state, request, call) => {
    const item = itemOf(state, request.itemId);
    const from = linkOf(state, item);
    if (from) throw new Refused('read-only', `Read-only, from ${from.name} @ ${from.link!.ref}`);
    const level = levelOf(state, item.id);
    if (!level?.ownLayout.length) return {};
    return noted(state, item, call, `Share the layout of ${item.name}`, () => {
      level.layout = level.ownLayout;
      level.ownLayout = [];
      return { message: `The layout of ${item.name} is now the shared one, saved in its .adp` };
    });
  });

  /* an arrow between two children of a level is a line of its .adp, added, changed and removed as a command */
  world.on(Levels.method.setFlow, (state, request, call) => {
    const item = noteLevel(state, request.itemId);
    const after = flowsAfter(
      item.flows.map(flow => [flow.fromId, flow.toId] as const),
      item.children,
      request,
      id => itemOf(state, id).name,
    );
    if (!after) return {};
    return noted(state, item, call, after.label, () => {
      item.flows = after.flows.map(([fromId, toId]) => create(FlowSchema, { fromId, toId }));
      tellSolution(world, state, call, [item]);
      return { message: after.message };
    });
  });

  /* who adds a note and when is said here, not by the page */
  world.on(Levels.method.addNote, (state, request, call) => {
    const item = noteLevel(state, request.itemId);
    const asked = request.noteId;
    const free = /^[A-Za-z0-9_-]{1,30}$/.test(asked) && !levelOf(state, item.id)?.notes.some(note => note.id === asked);
    const note = create(NoteSchema, {
      id: free ? asked : newShortGuid(),
      box: boxOf(request.box),
      colour: colourOf(request.colour || FIRST_COLOUR),
      text: textOf(request.text),
      author: call.user,
      addedAt: new Date().toISOString(),
    });
    return noted(state, item, call, `Add a note to ${item.name}`, () => {
      levelOf(state, item.id, true)!.notes.push(note);
      return { noteId: note.id };
    });
  });

  world.on(Levels.method.changeNote, (state, request, call) => {
    const item = noteLevel(state, request.itemId);
    const note = noteOf(state, item, request.noteId);
    const box = request.box ? boxOf(request.box, note.box) : undefined;
    const colour = request.colour === undefined ? undefined : colourOf(request.colour);
    const text = request.text === undefined ? undefined : textOf(request.text);
    const what = changeOf(note, box, colour, text);
    if (!what) return {};
    return noted(state, item, call, `${what} a note on ${item.name}`, () => {
      if (box) note.box = box;
      if (colour !== undefined) note.colour = colour;
      if (text !== undefined) note.text = text;
      return {};
    });
  });

  world.on(Levels.method.removeNote, (state, request, call) => {
    const item = noteLevel(state, request.itemId);
    const note = noteOf(state, item, request.noteId);
    return noted(state, item, call, `Delete a note from ${item.name}`, () => {
      const level = levelOf(state, item.id)!;
      level.notes = level.notes.filter(other => other !== note);
      return { message: 'Note deleted' };
    });
  });
}
