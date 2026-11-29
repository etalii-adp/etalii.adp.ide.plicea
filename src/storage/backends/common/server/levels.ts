/* The calls of the Levels store: how each level shows, the layout of its canvas, and the notes on it. */
import { create } from '@bufbuild/protobuf';
import { Refused } from '../../../backend';
import type { Item } from '../../../gen/adp/storage/v1/solution_pb';
import {
  Levels,
  NoteBoxSchema,
  NoteSchema,
  PlaceSchema,
  ViewMode,
  type Note,
  type NoteBox,
} from '../../../gen/adp/storage/v1/levels_pb';
import { newShortGuid } from '../../../ids';
import { OPTIONS } from '../catalogue/kinds';
import type { Call, ProjectState, World } from './core';
import { itemOf, levelOf, linkOf, mark, parentOf, step, tellContent, tellGit, tellLevels, viewOf } from './project';

/* how small and how large a note can be, and how long its text */
const SMALLEST = { width: 120, height: 72 };
const LARGEST = { width: 1200, height: 1200 };
const LONGEST = 20000;
const within = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, Number.isFinite(value) ? value : least));
/* a note's place and size as they are kept: whole numbers, and a size a note can have */
const boxOf = (box: NoteBox | undefined, otherwise?: NoteBox): NoteBox =>
  create(NoteBoxSchema, {
    x: Math.round(box?.x ?? otherwise?.x ?? 0),
    y: Math.round(box?.y ?? otherwise?.y ?? 0),
    width: Math.round(within(box?.width || otherwise?.width || 220, SMALLEST.width, LARGEST.width)),
    height: Math.round(within(box?.height || otherwise?.height || 150, SMALLEST.height, LARGEST.height)),
  });
const colours = OPTIONS['note-colours'];
function colourOf(colour: string): string {
  if (!colours.includes(colour)) throw new Refused('invalid', `A note cannot be ${colour || 'without a colour'}.`);
  return colour;
}
function textOf(text: string): string {
  if (text.length > LONGEST) throw new Refused('invalid', 'That is more than a note holds.');
  return text.replace(/\r\n?/g, '\n');
}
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
  const { server } = world;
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

  server.on(Levels.method.read, ref => world.project(ref.projectId).kept.levels!);

  /* sets how a level and everything under it is shown; a level that shows as its parent does keeps no setting of its
     own */
  server.on(Levels.method.setView, (request, call) => {
    const state = world.project(request.projectId);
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

  server.on(Levels.method.setShowAll, (request, call) => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    levelOf(state, item.id, true)!.showAll = request.showAll;
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {};
  });

  server.on(Levels.method.setLayout, (request, call) => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    levelOf(state, item.id, true)!.ownLayout = request.places.map(place => create(PlaceSchema, place));
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {};
  });

  server.on(Levels.method.resetLayout, (request, call) => {
    const state = world.project(request.projectId);
    const item = itemOf(state, request.itemId);
    const level = levelOf(state, item.id);
    if (level?.ownLayout.length) {
      level.ownLayout = [];
      tellLevels(world, state, call);
      tellContent(world, state, call);
    }
    return {};
  });

  /* who adds a note and when is said here, not by the page */
  server.on(Levels.method.addNote, (request, call) => {
    const state = world.project(request.projectId);
    const item = noteLevel(state, request.itemId);
    const note = create(NoteSchema, {
      id: newShortGuid(),
      box: boxOf(request.box),
      colour: colourOf(request.colour || colours[0]),
      text: textOf(request.text),
      author: call.user,
      addedAt: new Date().toISOString(),
    });
    return noted(state, item, call, `Add a note to ${item.name}`, () => {
      levelOf(state, item.id, true)!.notes.push(note);
      return { noteId: note.id };
    });
  });

  server.on(Levels.method.changeNote, (request, call) => {
    const state = world.project(request.projectId);
    const item = noteLevel(state, request.itemId);
    const note = noteOf(state, item, request.noteId);
    const box = request.box ? boxOf(request.box, note.box) : undefined;
    const colour = request.colour === undefined ? undefined : colourOf(request.colour);
    const text = request.text === undefined ? undefined : textOf(request.text);
    const moved =
      !!box &&
      !!note.box &&
      (box.x !== note.box.x || box.y !== note.box.y || box.width !== note.box.width || box.height !== note.box.height);
    const what =
      text !== undefined && text !== note.text
        ? 'Edit'
        : colour !== undefined && colour !== note.colour
          ? 'Recolour'
          : moved
            ? box.width !== note.box!.width || box.height !== note.box!.height
              ? 'Resize'
              : 'Move'
            : '';
    if (!what) return {};
    return noted(state, item, call, `${what} a note on ${item.name}`, () => {
      if (box) note.box = box;
      if (colour !== undefined) note.colour = colour;
      if (text !== undefined) note.text = text;
      return {};
    });
  });

  server.on(Levels.method.removeNote, (request, call) => {
    const state = world.project(request.projectId);
    const item = noteLevel(state, request.itemId);
    const note = noteOf(state, item, request.noteId);
    return noted(state, item, call, `Delete a note from ${item.name}`, () => {
      const level = levelOf(state, item.id)!;
      level.notes = level.notes.filter(other => other !== note);
      return { message: 'Note deleted' };
    });
  });
}
