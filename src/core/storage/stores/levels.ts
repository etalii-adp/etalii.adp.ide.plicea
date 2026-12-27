/* The levels: how each level of the hierarchy shows, the layout its canvas shares, the places of the cards a person
   moved, and the notes on its canvas. */
import {
  Levels,
  LevelsSnapshotSchema,
  ViewMode as KeptView,
  type LevelsSnapshot,
  type Note as KeptNote,
  type Place,
} from '../gen/adp/storage/v1/levels_pb';
import type { Link, ProjectCall } from '../link';
import type { Done } from '../views/documents';
import type { Item, Note, NoteBox, NoteChange, Point, ViewMode, Writable } from '../views';
import { newCallId } from '../ids';
import type { Removed } from './search';
import type { SolutionStore } from './solution';

const places = (list: Place[]): Map<string, Point> | undefined =>
  list.length ? new Map(list.map(place => [place.itemId, { x: place.x, y: place.y }])) : undefined;
/* the notes of a level as a page reads them; none is no list at all */
const notes = (list: KeptNote[]): Note[] | undefined =>
  list.length
    ? list.map(note => ({
        id: note.id,
        ...(note.of ? { of: note.of } : {}),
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

/* The levels of a project and how each is shown, as the program last said. */
export class LevelsStore {
  revision = 0;
  private last: LevelsSnapshot | undefined;
  private readonly call: ProjectCall;
  /* reads it again */
  readonly load: () => Promise<void>;

  private readonly solution: SolutionStore;

  constructor(link: Link, projectId: string, solution: SolutionStore) {
    this.solution = solution;

    this.call = link.of(projectId);
    this.load = link.snapshots(
      'Levels',
      projectId,
      LevelsSnapshotSchema,
      () => link.of(projectId, true)(Levels.method.read),
      snapshot => {
        this.take(snapshot);
      },
    );
    /* what a level keeps is put on the levels that arrive later as well */
    solution.onArrived(() => {
      if (this.last) {
        this.take(this.last);
      }
    });
  }

  setView(item: Item, mode: ViewMode): Promise<Done> {
    return this.call(Levels.method.setView, {
      itemId: item.id,
      view: mode === 'files' ? KeptView.FILES : KeptView.LOGICAL,
    });
  }
  setShowAll(item: Item, showAll: boolean): Promise<Done> {
    return this.call(Levels.method.setShowAll, { itemId: item.id, showAll });
  }
  /* keeps where a person put the cards of a level, by the id of each card's item */
  setLayout(level: Item, at: ReadonlyMap<string, Point>): Promise<Done> {
    return this.call(Levels.method.setLayout, {
      itemId: level.id,
      places: [...at].map(([itemId, point]) => ({ itemId, x: point.x, y: point.y })),
    });
  }
  resetLayout(level: Item): Promise<Done> {
    return this.call(Levels.method.resetLayout, { itemId: level.id });
  }
  /* adds an arrow between two children of a level (was is null), changes one, or removes one (now is null) */
  setFlow(level: Item, was: readonly [string, string] | null, now: readonly [string, string] | null): Promise<Done> {
    return this.call(Levels.method.setFlow, {
      itemId: level.id,
      fromWas: was?.[0] ?? '',
      toWas: was?.[1] ?? '',
      fromId: now?.[0] ?? '',
      toId: now?.[1] ?? '',
    });
  }
  /* makes the user's own layout the shared one, in the level's .adp file */
  shareLayout(level: Item): Promise<Done> {
    return this.call(Levels.method.shareLayout, { itemId: level.id });
  }

  /* puts a note on the canvas of a level; the backend says who added it and when. id is the id it is to have, where a
     collaboration gave it one; of is the child item the note shows in the place of its card, whose file is its text. */
  async addNote(level: Item, box: NoteBox, colour = '', text = '', id = '', of = ''): Promise<NoteAdded> {
    const added = await this.call(Levels.method.addNote, {
      itemId: level.id,
      box,
      colour,
      text,
      noteId: id,
      of,
    });
    const note = level.notes?.find(note => note.id === added.noteId);
    if (!note) {
      throw new Error('The note that was added is not on its level.');
    }
    return { note, message: added.message };
  }
  changeNote(level: Item, noteId: string, change: NoteChange): Promise<Done> {
    return this.call(Levels.method.changeNote, { itemId: level.id, noteId, ...change });
  }
  /* takes a note off the canvas of a level; undo names the change, to take it back */
  async removeNote(level: Item, noteId: string): Promise<Removed> {
    const id = newCallId();
    const done = await this.call(Levels.method.removeNote, { itemId: level.id, noteId }, id);
    return { message: done.message, undo: id };
  }

  private take(snapshot: LevelsSnapshot): void {
    this.last = snapshot;
    this.revision = snapshot.revision;
    for (const item of this.solution.all() as IterableIterator<Writable<Item>>) {
      item.mode = undefined;
      item.showAll = undefined;
      item.shared = undefined;
      item.own = undefined;
      item.notes = undefined;
    }
    for (const level of snapshot.levels) {
      const live: Writable<Item> | undefined = this.solution.byId(level.itemId);
      if (!live) {
        continue;
      }
      live.mode = level.view === KeptView.FILES ? 'files' : level.view === KeptView.LOGICAL ? 'logical' : undefined;
      live.showAll = level.showAll;
      live.shared = places(level.layout);
      live.own = places(level.ownLayout);
      live.notes = notes(level.notes);
    }
  }
}
