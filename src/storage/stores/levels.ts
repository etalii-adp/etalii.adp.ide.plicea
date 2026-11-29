/* The levels: how each level of the hierarchy shows, the layout its canvas shares, the places of the cards a person
   moved, and the notes on its canvas. */
import { fromBinary } from '@bufbuild/protobuf';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import {
  Levels,
  LevelsSnapshotSchema,
  ViewMode as KeptView,
  type LevelsSnapshot,
  type Note as KeptNote,
  type Place,
} from '../gen/adp/storage/v1/levels_pb';
import type { Link } from '../link';
import type { Done, Item, Note, NoteBox, NoteChange, Point, ViewMode, Writable } from '../views';
import { newCallId } from '../ids';
import type { Removed, SolutionStore } from './solution';

const places = (list: Place[]): Map<string, Point> | undefined =>
  list.length ? new Map(list.map(place => [place.itemId, { x: place.x, y: place.y }])) : undefined;
/* the notes of a level as a page reads them; none is no list at all */
const notes = (list: KeptNote[]): Note[] | undefined =>
  list.length
    ? list.map(note => ({
        id: note.id,
        x: note.box?.x ?? 0,
        y: note.box?.y ?? 0,
        width: note.box?.width ?? 0,
        height: note.box?.height ?? 0,
        colour: note.colour,
        text: note.text,
        author: note.author,
        addedAt: new Date(note.addedAt),
      }))
    : undefined;
/* what adding a note answers: the note as the level has it now */
export interface NoteAdded extends Done {
  readonly note: Note;
}

export class LevelsStore {
  revision = 0;
  constructor(
    private readonly link: Link,
    private readonly projectId: string,
    private readonly solution: SolutionStore,
  ) {
    link.listen(
      'Levels',
      projectId,
      event => this.apply(event),
      () => this.load(),
    );
  }
  async load(): Promise<void> {
    this.take(await this.link.call(Levels.method.read, { projectId: this.projectId }));
  }

  setView(item: Item, mode: ViewMode): Promise<Done> {
    return this.link.call(Levels.method.setView, {
      projectId: this.projectId,
      itemId: item.id,
      view: mode === 'files' ? KeptView.FILES : KeptView.LOGICAL,
    });
  }
  setShowAll(item: Item, showAll: boolean): Promise<Done> {
    return this.link.call(Levels.method.setShowAll, { projectId: this.projectId, itemId: item.id, showAll });
  }
  /* keeps where a person put the cards of a level, by the id of each card's item */
  setLayout(level: Item, at: ReadonlyMap<string, Point>): Promise<Done> {
    return this.link.call(Levels.method.setLayout, {
      projectId: this.projectId,
      itemId: level.id,
      places: [...at].map(([itemId, point]) => ({ itemId, x: point.x, y: point.y })),
    });
  }
  resetLayout(level: Item): Promise<Done> {
    return this.link.call(Levels.method.resetLayout, { projectId: this.projectId, itemId: level.id });
  }

  /* puts a note on the canvas of a level; the backend says who added it and when */
  async addNote(level: Item, box: NoteBox, colour = '', text = ''): Promise<NoteAdded> {
    const added = await this.link.call(Levels.method.addNote, {
      projectId: this.projectId,
      itemId: level.id,
      box,
      colour,
      text,
    });
    const note = level.notes?.find(note => note.id === added.noteId);
    if (!note) throw new Error('The note that was added is not on its level.');
    return { note, message: added.message };
  }
  changeNote(level: Item, noteId: string, change: NoteChange): Promise<Done> {
    return this.link.call(Levels.method.changeNote, { projectId: this.projectId, itemId: level.id, noteId, ...change });
  }
  /* takes a note off the canvas of a level; undo names the change, to take it back */
  async removeNote(level: Item, noteId: string): Promise<Removed> {
    const id = newCallId();
    const done = await this.link.call(
      Levels.method.removeNote,
      { projectId: this.projectId, itemId: level.id, noteId },
      id,
    );
    return { message: done.message, undo: id };
  }

  private apply(event: Event): void {
    if (event.revision <= this.revision) return;
    this.take(fromBinary(LevelsSnapshotSchema, event.changes));
  }
  private take(snapshot: LevelsSnapshot): void {
    this.revision = snapshot.revision;
    for (const item of this.solution.all() as IterableIterator<Writable<Item>>) {
      item.mode = undefined;
      item.showAll = undefined;
      item.shared = undefined;
      item.own = undefined;
      item.notes = undefined;
    }
    for (const level of snapshot.levels) {
      const live = this.solution.byId(level.itemId) as Writable<Item> | undefined;
      if (!live) continue;
      live.mode = level.view === KeptView.FILES ? 'files' : level.view === KeptView.LOGICAL ? 'logical' : undefined;
      live.showAll = level.showAll;
      live.shared = places(level.layout);
      live.own = places(level.ownLayout);
      live.notes = notes(level.notes);
    }
  }
}
