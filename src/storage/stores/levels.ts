/* The levels: how each level of the hierarchy shows, the layout its canvas shares, the places of the cards a person moved, and the notes on its canvas. */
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
  list.length ? new Map(list.map(p => [p.itemId, { x: p.x, y: p.y }])) : undefined;
/* the notes of a level as a page reads them; none is no list at all */
const notes = (list: KeptNote[]): Note[] | undefined =>
  list.length
    ? list.map(n => ({
        id: n.id,
        x: n.box?.x ?? 0,
        y: n.box?.y ?? 0,
        width: n.box?.width ?? 0,
        height: n.box?.height ?? 0,
        colour: n.colour,
        text: n.text,
        author: n.author,
        addedAt: new Date(n.addedAt),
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

  setView(x: Item, mode: ViewMode): Promise<Done> {
    return this.link.call(Levels.method.setView, {
      projectId: this.projectId,
      itemId: x.id,
      view: mode === 'files' ? KeptView.FILES : KeptView.LOGICAL,
    });
  }
  setShowAll(x: Item, showAll: boolean): Promise<Done> {
    return this.link.call(Levels.method.setShowAll, { projectId: this.projectId, itemId: x.id, showAll });
  }
  /* keeps where a person put the cards of a level, by the id of each card's item */
  setLayout(level: Item, at: ReadonlyMap<string, Point>): Promise<Done> {
    return this.link.call(Levels.method.setLayout, {
      projectId: this.projectId,
      itemId: level.id,
      places: [...at].map(([itemId, p]) => ({ itemId, x: p.x, y: p.y })),
    });
  }
  resetLayout(level: Item): Promise<Done> {
    return this.link.call(Levels.method.resetLayout, { projectId: this.projectId, itemId: level.id });
  }

  /* puts a note on the canvas of a level; the backend says who added it and when */
  async addNote(level: Item, box: NoteBox, colour = '', text = ''): Promise<NoteAdded> {
    const r = await this.link.call(Levels.method.addNote, {
      projectId: this.projectId,
      itemId: level.id,
      box,
      colour,
      text,
    });
    const note = level.notes?.find(n => n.id === r.noteId);
    if (!note) throw new Error('The note that was added is not on its level.');
    return { note, message: r.message };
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
  private take(s: LevelsSnapshot): void {
    this.revision = s.revision;
    for (const x of this.solution.all() as IterableIterator<Writable<Item>>) {
      x.mode = undefined;
      x.showAll = undefined;
      x.shared = undefined;
      x.own = undefined;
      x.notes = undefined;
    }
    for (const l of s.levels) {
      const x = this.solution.byId(l.itemId) as Writable<Item> | undefined;
      if (!x) continue;
      x.mode = l.view === KeptView.FILES ? 'files' : l.view === KeptView.LOGICAL ? 'logical' : undefined;
      x.showAll = l.showAll;
      x.shared = places(l.layout);
      x.own = places(l.ownLayout);
      x.notes = notes(l.notes);
    }
  }
}
