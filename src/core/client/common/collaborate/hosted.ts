/* The collaborations of the IDE page (spec 102), on its content store: a document is read as the page holds it and
   written for a collaboration, which keeps no command of the history (research R8). The connection is loaded the
   first time a collaboration starts, so a page that shares nothing never loads it. */
import { layoutOf } from '../ide/card-places';
import { byId } from '../ide/model';
import { own, state, toolChanged } from '../ide/state';
import { effect } from '@preact/signals-core';
import { personal } from '../../../storage';
import { act, project, storage } from '../ide/storage';
import type { Item } from '../ide/types';
import type { CanvasDocument } from '../../../storage/collaborate/canvas';
import { connectingFor, Hostings, sharedViewFor, type Page } from './session';

/* the canvas of a level as a guest sees it: the places of the cards it shows, the arrows between them, and the notes */
function canvasOf(level: Item, shown: ReadonlySet<string>): CanvasDocument {
  const children = level.children ?? [];
  const places = layoutOf(level);
  return {
    places: children.flatMap((child, at) =>
      shown.has(child.id) ? [{ item: child.id, x: Math.round(places[at].x), y: Math.round(places[at].y) }] : [],
    ),
    flows: (level.flows ?? [])
      .filter(([from, to]) => shown.has(from.id) && shown.has(to.id))
      .map(([from, to]) => [from.id, to.id] as [string, string]),
    notes: (level.notes ?? []).map(note => ({
      id: note.id,
      x: note.x,
      y: note.y,
      width: note.width,
      height: note.height,
      colour: note.colour,
      text: note.text,
      author: note.author,
      addedAt: note.addedAt.toISOString(),
    })),
  };
}
/* Writes what a collaboration changed of the canvas of a level: the places of the cards, which are this person's own
   layout, the arrows that were added or taken away, and the notes. */
async function writeCanvas(level: Item, before: CanvasDocument, after: CanvasDocument): Promise<void> {
  const key = (place: { x: number; y: number }): string => `${place.x},${place.y}`;
  const was = new Map(before.places.map(place => [place.item, key(place)]));
  if (after.places.some(place => was.get(place.item) !== key(place))) {
    const children = level.children ?? [];
    const places = layoutOf(level);
    const moved = new Map(after.places.map(place => [place.item, { x: place.x, y: place.y }]));
    await act(
      project.levels.setLayout(
        level,
        new Map(children.map((child, at) => [child.id, moved.get(child.id) ?? places[at]])),
      ),
    );
  }
  const pair = ([from, to]: readonly [string, string]): string => `${from}>${to}`;
  const had = new Set(before.flows.map(pair));
  const has = new Set(after.flows.map(pair));
  for (const flow of before.flows) if (!has.has(pair(flow))) await act(project.levels.setFlow(level, flow, null));
  for (const flow of after.flows) if (!had.has(pair(flow))) await act(project.levels.setFlow(level, null, flow));
  const notes = new Map(before.notes.map(note => [note.id, note]));
  const kept = new Set(after.notes.map(note => note.id));
  for (const note of before.notes) if (!kept.has(note.id)) await act(project.levels.removeNote(level, note.id));
  for (const note of after.notes) {
    const old = notes.get(note.id);
    const box = { x: note.x, y: note.y, width: note.width, height: note.height };
    if (!old) await act(project.levels.addNote(level, box, note.colour, note.text, note.id));
    else {
      const moved = old.x !== note.x || old.y !== note.y || old.width !== note.width || old.height !== note.height;
      const change = {
        ...(moved ? { box } : {}),
        ...(old.colour !== note.colour ? { colour: note.colour } : {}),
        ...(old.text !== note.text ? { text: note.text } : {}),
      };
      if (Object.keys(change).length) await act(project.levels.changeNote(level, note.id, change));
    }
  }
}

/* the address of the shared view beside the page of the IDE (src/core/client/collaborate/), where the storage names none */
const SHARED_VIEW = '../collaborate/';
/* how this page connects now: its address, the person's settings, the deployment's, the defaults (R11) */
const connectingNow = () =>
  connectingFor(location.search, personal.get().collaborate, storage.identity.collaborateDefaults);

export const ide: Page = {
  doc: item => project.content.doc<unknown>(item),
  write: async (item: Item, doc) => {
    await project.content.settled(item);
    await act(project.content.write(item, doc, undefined, true));
  },
  now: item => byId(item.id),
  byId,
  onArrive: listener => project.content.onArrive(listener),
  redraw: () => toolChanged({ view: true, sheet: true }),
  wire: async room => (await import('../../../storage/collaborate/channel')).wireOf(room, connectingNow()),
  /* the shared view, with the relays this page meets its guests at */
  sharedView: () =>
    sharedViewFor(new URL(storage.identity.sharedView || SHARED_VIEW, location.href).href, connectingNow()),
  children: (item, holder) => {
    if (!project.solution.held(item, holder)) void project.solution.expand(item, holder);
    return item.children;
  },
  release: holder => project.solution.release(holder),
  canvas: canvasOf,
  writeCanvas,
  file: (owner, path) => {
    const read = project.content.file(owner, path);
    return (
      read && {
        text: read.text,
        version: read.version,
        notText: read.notText,
        writable: read.editable && !read.readOnly,
      }
    );
  },
  saveFile: (owner, path, text, version) => project.content.save(owner, text, version, { owner, path }),
  /* what a collaboration of a hierarchy is told of, once for what changed at one time: a store took a change, the
     items that are expanded are others, or an item that was asked for arrived */
  onChanged: listener => {
    let soon = false;
    const told = (): void => {
      if (soon) return;
      soon = true;
      queueMicrotask(() => {
        soon = false;
        listener();
      });
    };
    const unapplied = storage.onApplied(told);
    let first = true;
    const unexpanded = effect(() => {
      void state.expanded;
      if (first) first = false;
      else told();
    });
    const unarrived = project.solution.onArrived(listener);
    return () => {
      unapplied();
      unexpanded();
      unarrived();
    };
  },
};

export const hostings = new Hostings(ide);
/* which items are shared, as the Explorer marks them, and with how many each tab is, as the tabs say: those parts read
   them, and the document area says when either changed (document-area.ts) */
export const sharingShown = own();
export const tabsShared = own();

/* The host changed a shared document: the collaboration carries it out as a step of the host's and writes it.
   Answers false where the document is not shared, and it is written as any other. */
export async function changedShared(item: Item, doc: unknown, label: string, from?: unknown): Promise<boolean> {
  const hosting = hostings.of(item);
  if (!hosting) return false;
  await hosting.collaboration.hostChanged(doc, label, item.id, from);
  return true;
}
