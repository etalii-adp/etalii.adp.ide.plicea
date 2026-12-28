/* What a collaboration needs of the IDE page (spec 102), which the page hands collaborate's part (page-parts.ts,
   SharedPage): a document is read as the content store holds it and written for a collaboration, which keeps no
   command of the history (research R8). The connection is loaded the first time a collaboration starts, so a page
   that shares nothing never loads it. */
import { effect } from '@preact/signals-core';
import { layoutOf } from '../canvases/card-places';
import { byId, pathIn } from '../model';
import { state, toolChanged } from '../state';
import { personal } from '../../../../storage';
import { act, openedProject, pageStorage } from '../storage';
import type { Item } from '../types';
import type { SharedPage } from '../../../contract/page-reach';
import { BASE_TOOLS, PAGE_TOOLS } from '../../../../loader/client/page-tools';
import type { CanvasDocument } from '../../../../storage/collaborate/canvas';
import { findingsOf } from '../../../../storage/collaborate/findings';
import { connectingFor, sharedViewFor } from '../../../../storage/collaborate/wire';
import { nth } from '../../../../platform/present';
import { toolsSent } from '../tools/tool-sent';

/* the canvas of a level as a guest sees it: the places of the cards it shows, the arrows between them, and the notes */
function canvasOf(level: Item, shown: ReadonlySet<string>): CanvasDocument {
  const children = level.children ?? [];
  const places = layoutOf(level);
  return {
    places: children.flatMap((child, at) =>
      shown.has(child.id)
        ? [{ item: child.id, x: Math.round(nth(places, at).x), y: Math.round(nth(places, at).y) }]
        : [],
    ),
    flows: (level.flows ?? [])
      .filter(([from, to]) => shown.has(from.id) && shown.has(to.id))
      .map(([from, to]) => [from.id, to.id] as [string, string]),
    notes: (level.notes ?? []).map(note => ({
      id: note.id,
      ...(note.of ? { of: note.of } : {}),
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
      openedProject().levels.setLayout(
        level,
        new Map(children.map((child, at) => [child.id, moved.get(child.id) ?? nth(places, at)])),
      ),
    );
  }
  const pair = ([from, to]: readonly [string, string]): string => `${from}>${to}`;
  const had = new Set(before.flows.map(pair));
  const has = new Set(after.flows.map(pair));
  for (const flow of before.flows) {
    if (!has.has(pair(flow))) {
      await act(openedProject().levels.setFlow(level, flow, null));
    }
  }
  for (const flow of after.flows) {
    if (!had.has(pair(flow))) {
      await act(openedProject().levels.setFlow(level, null, flow));
    }
  }
  const notes = new Map(before.notes.map(note => [note.id, note]));
  const kept = new Set(after.notes.map(note => note.id));
  for (const note of before.notes) {
    if (!kept.has(note.id)) {
      await act(openedProject().levels.removeNote(level, note.id));
    }
  }
  for (const note of after.notes) {
    const old = notes.get(note.id);
    const box = { x: note.x, y: note.y, width: note.width, height: note.height };
    if (!old) {
      await act(openedProject().levels.addNote(level, box, note.colour, note.of ? '' : note.text, note.id, note.of));
    } else {
      const moved = old.x !== note.x || old.y !== note.y || old.width !== note.width || old.height !== note.height;
      const change = {
        ...(moved ? { box } : {}),
        ...(old.colour !== note.colour ? { colour: note.colour } : {}),
        ...(old.text !== note.text && !note.of ? { text: note.text } : {}),
      };
      if (Object.keys(change).length) {
        await act(openedProject().levels.changeNote(level, note.id, change));
      }
    }
  }
}

/* the address of the shared view beside the page of the IDE (src/core/client/collaborate/), where the storage names none */
const SHARED_VIEW = '../collaborate/';
/* how this page connects now: its address, the person's settings, the deployment's, the defaults (R11) */
const connectingNow = () =>
  connectingFor(location.search, personal.get().collaborate, pageStorage().identity.collaborateDefaults);

export const sharedPage: SharedPage = {
  doc: item => openedProject().content.doc<unknown>(item),
  write: async (item: Item, doc) => {
    await openedProject().content.settled(item);
    await act(openedProject().content.write(item, doc, undefined, true));
  },
  text: item => {
    const text = openedProject().content.text(item);
    return text !== undefined && openedProject().content.held(item)?.notText ? null : text;
  },
  writeText: async (item: Item, text) => {
    await openedProject().content.settled(item);
    await act(openedProject().content.write(item, text, undefined, true));
  },
  now: item => byId(item.id),
  byId,
  onArrive: listener => openedProject().content.onArrive(listener),
  redraw: () => {
    toolChanged({ view: true, sheet: true });
  },
  wire: async room => (await import('../../../../storage/collaborate/channel')).wireOf(room, connectingNow()),
  /* the shared view, with the relays this page meets its guests at */
  sharedView: () =>
    sharedViewFor(new URL(pageStorage().identity.sharedView || SHARED_VIEW, location.href).href, connectingNow()),
  toolVersion: kind => PAGE_TOOLS.versionOf(kind) ?? BASE_TOOLS.versionOf(kind),
  callForGuest: (item, tool, name, args) => openedProject().tools.callForGuest(item.id, name, args, tool),
  bytes: (item, path) => openedProject().content.beside(item, path),
  toolSent: async kind => JSON.stringify(await toolsSent(kind)),
  children: (item, holder) => {
    if (!openedProject().solution.held(item, holder)) {
      void openedProject().solution.expand(item, holder);
    }
    return item.children;
  },
  release: holder => {
    openedProject().solution.release(holder);
  },
  canvas: canvasOf,
  writeCanvas,
  ignored: (owner, paths) => openedProject().content.ignored(owner, paths),
  fileNow: (owner, path) => openedProject().content.again(owner, { owner, path }),
  findings: items => findingsOf(items, openedProject().status, pathIn),
  file: (owner, path) => {
    const read = openedProject().content.file(owner, path, true);
    return (
      read && {
        text: read.text,
        version: read.version,
        notText: read.notText,
        writable: read.editable && !read.readOnly,
      }
    );
  },
  saveFile: (owner, path, text, version) => openedProject().content.save(owner, text, version, { owner, path }),
  /* what a collaboration of a hierarchy is told of, once for what changed at one time: a store took a change, the
     items that are expanded are others, or an item that was asked for arrived */
  onChanged: listener => {
    let soon = false;
    const told = (): void => {
      if (soon) {
        return;
      }
      soon = true;
      queueMicrotask(() => {
        soon = false;
        listener();
      });
    };
    const unapplied = pageStorage().onApplied(told);
    let first = true;
    const unexpanded = effect(() => {
      void state.expanded;
      if (first) {
        first = false;
      } else {
        told();
      }
    });
    const unarrived = openedProject().solution.onArrived(listener);
    return () => {
      unapplied();
      unexpanded();
      unarrived();
    };
  },
};
