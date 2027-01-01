/* The canvas of a level in a guest's project (project.ts): as the lines its .adp keeps, and as those lines read. */
import type { CanvasDocument } from '../../../storage/collaborate/canvas';
import { readSettings, readUserSettings } from '../../../disk/write-settings';
import { isFlow, isNote, isPlace, type CanvasLine, type PlaceLine } from '../../../platform/adp-file';

/** the canvas of a level as the lines of its .adp */
export function linesOf(canvas: CanvasDocument, here: ReadonlySet<string>): CanvasLine[] {
  return [
    ...canvas.places
      .filter(place => here.has(place.item))
      .map(place => ({ place: place.item, x: place.x, y: place.y })),
    ...canvas.flows.filter(([from, to]) => here.has(from) && here.has(to)).map(([from, to]) => ({ from, to })),
    ...canvas.notes.map(note => ({
      note: note.id,
      ...(note.of ? { of: note.of } : {}),
      by: note.author,
      at: note.addedAt,
      color: note.color,
      box: { x: note.x, y: note.y, width: note.width, height: note.height },
      text: note.text,
    })),
  ];
}

/** The canvas of a level as its files hold it: what its .adp says, and a card where the person's own settings place
    it. here is the items the level holds. */
export function canvasOf(shared: string, own: string | null | undefined, here: readonly string[]): CanvasDocument {
  const read = readSettings(shared);
  const lines = 'settings' in read ? read.settings.canvas : [];
  const user = own === null || own === undefined ? undefined : readUserSettings(own);
  const mine = new Map<string, PlaceLine>(
    (user && 'settings' in user ? user.settings.canvas : []).map(place => [place.place, place]),
  );
  const places = new Map(lines.filter(isPlace).map(place => [place.place, place]));
  return {
    places: here.flatMap(item => {
      const place = mine.get(item) ?? places.get(item);
      return place ? [{ item, x: Math.round(place.x), y: Math.round(place.y) }] : [];
    }),
    flows: lines.filter(isFlow).map(flow => [flow.from, flow.to] as [string, string]),
    notes: lines.filter(isNote).map(note => ({
      id: note.note,
      ...(note.of ? { of: note.of } : {}),
      x: note.box.x,
      y: note.box.y,
      width: note.box.width,
      height: note.box.height,
      color: note.color,
      text: note.text,
      author: note.by,
      addedAt: note.at,
    })),
  };
}
