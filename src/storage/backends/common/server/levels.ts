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
const within = (v: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, Number.isFinite(v) ? v : least));
/* a note's place and size as they are kept: whole numbers, and a size a note can have */
const boxOf = (b: NoteBox | undefined, otherwise?: NoteBox): NoteBox =>
  create(NoteBoxSchema, {
    x: Math.round(b?.x ?? otherwise?.x ?? 0),
    y: Math.round(b?.y ?? otherwise?.y ?? 0),
    width: Math.round(within(b?.width || otherwise?.width || 220, SMALLEST.width, LARGEST.width)),
    height: Math.round(within(b?.height || otherwise?.height || 150, SMALLEST.height, LARGEST.height)),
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
  const x = itemOf(state, id);
  const from = linkOf(state, x);
  if (!x.container) throw new Refused('invalid', `${x.name} has no canvas.`);
  if (from) throw new Refused('read-only', `Read-only, from ${from.name} @ ${from.link!.ref}`);
  return x;
}
function noteOf(state: ProjectState, x: Item, id: string): Note {
  const note = levelOf(state, x.id)?.notes.find(n => n.id === id);
  if (!note) throw new Refused('gone', 'That note is no longer there.');
  return note;
}

export function serveLevels(world: World): void {
  const { server } = world;
  /* a change to the notes of a level is a change to its .adp file, and can be taken back */
  const noted = <T>(state: ProjectState, x: Item, call: Call, label: string, run: () => T): T =>
    step(world, state, call, label, () => {
      const result = run();
      mark(world, state, x);
      tellLevels(world, state, call);
      tellGit(world, state, call);
      tellContent(world, state, call);
      return result;
    });

  server.on(Levels.method.read, r => world.project(r.projectId).kept.levels!);

  /* sets how a level and everything under it is shown; a level that shows as its parent does keeps no setting of its own */
  server.on(Levels.method.setView, (r, call) => {
    const state = world.project(r.projectId);
    const x = itemOf(state, r.itemId);
    const p = parentOf(state, x);
    const level = levelOf(state, x.id, true)!;
    level.view =
      (p && viewOf(state, p) === r.view) || (!p && r.view === ViewMode.LOGICAL) ? ViewMode.UNSPECIFIED : r.view;
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {
      message: `${x.name} now shows as ${r.view === ViewMode.FILES ? 'File System' : 'Logical Structure'}. Saved in its .user.adp`,
    };
  });

  server.on(Levels.method.setShowAll, (r, call) => {
    const state = world.project(r.projectId);
    const x = itemOf(state, r.itemId);
    levelOf(state, x.id, true)!.showAll = r.showAll;
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {};
  });

  server.on(Levels.method.setLayout, (r, call) => {
    const state = world.project(r.projectId);
    const x = itemOf(state, r.itemId);
    levelOf(state, x.id, true)!.ownLayout = r.places.map(p => create(PlaceSchema, p));
    tellLevels(world, state, call);
    tellContent(world, state, call);
    return {};
  });

  server.on(Levels.method.resetLayout, (r, call) => {
    const state = world.project(r.projectId);
    const x = itemOf(state, r.itemId);
    const level = levelOf(state, x.id);
    if (level?.ownLayout.length) {
      level.ownLayout = [];
      tellLevels(world, state, call);
      tellContent(world, state, call);
    }
    return {};
  });

  /* who adds a note and when is said here, not by the page */
  server.on(Levels.method.addNote, (r, call) => {
    const state = world.project(r.projectId);
    const x = noteLevel(state, r.itemId);
    const note = create(NoteSchema, {
      id: newShortGuid(),
      box: boxOf(r.box),
      colour: colourOf(r.colour || colours[0]),
      text: textOf(r.text),
      author: call.user,
      addedAt: new Date().toISOString(),
    });
    return noted(state, x, call, `Add a note to ${x.name}`, () => {
      levelOf(state, x.id, true)!.notes.push(note);
      return { noteId: note.id };
    });
  });

  server.on(Levels.method.changeNote, (r, call) => {
    const state = world.project(r.projectId);
    const x = noteLevel(state, r.itemId);
    const note = noteOf(state, x, r.noteId);
    const box = r.box ? boxOf(r.box, note.box) : undefined;
    const colour = r.colour === undefined ? undefined : colourOf(r.colour);
    const text = r.text === undefined ? undefined : textOf(r.text);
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
    return noted(state, x, call, `${what} a note on ${x.name}`, () => {
      if (box) note.box = box;
      if (colour !== undefined) note.colour = colour;
      if (text !== undefined) note.text = text;
      return {};
    });
  });

  server.on(Levels.method.removeNote, (r, call) => {
    const state = world.project(r.projectId);
    const x = noteLevel(state, r.itemId);
    const note = noteOf(state, x, r.noteId);
    return noted(state, x, call, `Delete a note from ${x.name}`, () => {
      const level = levelOf(state, x.id)!;
      level.notes = level.notes.filter(n => n !== note);
      return { message: 'Note deleted' };
    });
  });
}
