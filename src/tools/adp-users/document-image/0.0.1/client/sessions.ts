/* The images this page works on, each by its item: the picture as it was read, and what was done to it since. A change shows
   at once and is then put into the file, one after another, each a step of Undo; the picture it is made from is always the
   one that was read, so that a JPEG file is written from its original pixels however often it is changed. What each file
   the page wrote was made of is remembered, so that after Undo and Redo what is drawn can still be selected. Reading and
   writing a picture is handed in by the view (opened.ts), so that the Properties, which are there before a picture is
   opened, load nothing of it. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { ImageFormat, ImageInfo, Kept } from '../../../../libraries/library-image/0.0.1/client/public';
import { untouched, type ImageDocument } from '../document';
import type { EarlierImage } from '../format/earlier';

/** A picture as it was read. */
export interface Picture {
  readonly bytes: Uint8Array;
  readonly info: ImageInfo;
  readonly picture: HTMLImageElement;
  /* what its file says beside the picture, which goes into the file it is written over with */
  readonly kept?: Kept | undefined;
  /* a smaller copy of a picture that is too large to be sent whole to a guest */
  readonly reduced: boolean;
}
/** What the page shows of an image: the picture, and what was done to it. */
export interface Worked {
  readonly from: Picture;
  readonly doc: ImageDocument;
  /* the format its file has, which stays as it is whatever picture is put in it */
  readonly format: ImageFormat;
}
/* what a file is that is shown in no canvas */
export type NoPicture =
  { readonly is: 'empty' | 'unknown' | 'broken' } | { readonly is: 'earlier'; readonly image: EarlierImage };

export interface Making {
  /* the picture a file holds */
  read: (text: string) => Promise<Picture | NoPicture>;
  /* the file of what was done to a picture, in its format */
  write: (worked: Worked) => Promise<string>;
}

/* a change that is not in the file yet */
interface Waiting {
  readonly to: Worked;
  readonly label: string;
  /* a change of the same thing takes the place of one that still waits, as the next place of a slider */
  readonly of?: string | undefined;
}

/* What the files this page read and wrote were made of, by the file itself, the last one last; the oldest is forgotten
   where they are more than this together, in letters of their base64. */
const MOST_REMEMBERED = 256 * 1024 * 1024;
const remembered = new Map<string, Worked>();
let rememberedSize = 0;
function remember(text: string, worked: Worked): void {
  if (remembered.delete(text)) {
    rememberedSize -= text.length;
  }
  remembered.set(text, worked);
  rememberedSize += text.length;
  for (const oldest of remembered.keys()) {
    if (rememberedSize <= MOST_REMEMBERED || oldest === text) {
      break;
    }
    remembered.delete(oldest);
    rememberedSize -= oldest.length;
  }
}

/* What an image tool keeps of one open picture: what shows, the changes on their way into the file, and the most a
   guest may write. */
export class Session {
  /* what shows, with the changes that are on their way into the file */
  worked: Worked | undefined;
  none: NoPicture | undefined;
  /* the longest file that may be written, where this page is a guest's */
  most = Infinity;
  /* the file as the page has it, the one that is read, and the one that shows */
  private latest: string | undefined;
  private reading: string | undefined;
  private shown: string | undefined;
  private waiting: Waiting[] = [];
  private writing = false;
  private readonly told = new Set<(refused: boolean) => void>();

  private host: ToolHost;
  private item: Item;
  private readonly making: Making;

  constructor(host: ToolHost, item: Item, making: Making) {
    this.host = host;
    this.item = item;
    this.making = making;
  }

  /** Told whenever what shows is another; refused where that is because a change was not made. */
  watch(tell: (refused: boolean) => void): () => void {
    this.told.add(tell);
    return () => this.told.delete(tell);
  }
  private tell(refused = false): void {
    for (const tell of this.told) {
      tell(refused);
    }
    this.host.shell.redraw({ view: false, sheet: true });
  }

  /** The file as the page has it now: another one is shown as it is, or as this page made it. */
  see(host: ToolHost, item: Item, text: string): void {
    [this.host, this.item, this.latest] = [host, item, text];
    if (!this.writing) {
      this.take(text);
    }
  }
  private take(text: string): void {
    if (text === this.shown || text === this.reading) {
      return;
    }
    const known = remembered.get(text);
    if (known) {
      remember(text, known);
      this.arrived(text, known);
      return;
    }
    this.reading = text;
    void this.making
      .read(text)
      .catch((): NoPicture => ({ is: 'broken' }))
      .then(read => {
        /* another one took its place meanwhile */
        if (this.reading !== text) {
          return;
        }
        if ('is' in read) {
          this.arrived(text, undefined, read);
        } else {
          const worked = { from: read, doc: untouched(), format: read.info.format };
          remember(text, worked);
          this.arrived(text, worked);
        }
      });
  }
  private arrived(text: string, worked: Worked | undefined, none?: NoPicture): void {
    this.reading = undefined;
    this.shown = text;
    this.become(worked, none);
  }
  private become(worked: Worked | undefined, none?: NoPicture, refused = false): void {
    [this.worked, this.none] = [worked, none];
    this.tell(refused);
  }

  /** Whether the file holds a picture that moves; one that was put into a file of another format is a still one there. */
  get moves(): boolean {
    const { from, format } = this.worked ?? {};
    return !!from?.info.moves && from.info.format === format;
  }
  /** Why the picture cannot be changed, whoever may write its file. */
  get fixed(): string | undefined {
    return this.moves
      ? 'A picture that moves is only shown here: writing it would leave one still picture of it. Save it as another file to work on that.'
      : this.worked?.from.reduced
        ? 'This is a smaller copy of a large picture, which only its host changes.'
        : undefined;
  }

  /** Changes what is done to the picture, and puts it into the file. */
  change(by: (doc: ImageDocument) => void, label: string, of?: string): void {
    if (!this.worked || this.fixed) {
      return;
    }
    const doc = structuredClone(this.worked.doc);
    by(doc);
    if (JSON.stringify(doc) !== JSON.stringify(this.worked.doc)) {
      this.put({ ...this.worked, doc }, label, of);
    }
  }
  /** Puts another picture in the place of this one, in the format its file has. */
  async replace(text: string): Promise<boolean> {
    const read = await this.making.read(text);
    if ('is' in read) {
      return false;
    }
    const format = this.worked?.format ?? read.info.format;
    this.put({ from: read, doc: untouched(), format }, 'Replace picture');
    return true;
  }

  private put(to: Worked, label: string, of?: string): void {
    const last = this.waiting.at(-1);
    if (of && last?.of === of) {
      this.waiting.pop();
    }
    this.waiting.push({ to, label, of });
    this.become(to);
    if (!this.writing) {
      this.writing = true;
      /* Undo waits for what is on its way into the file */
      this.host.hierarchy.onItsWay(this.writeAll());
    }
  }
  private async writeAll(): Promise<void> {
    let why: string | undefined;
    try {
      for (let next = this.waiting.shift(); next; next = this.waiting.shift()) {
        why = await this.write(next);
        if (why !== undefined) {
          break;
        }
      }
    } catch (error) {
      why = error instanceof Error ? error.message : String(error);
    }
    this.writing = false;
    const now = this.latest;
    if (why === undefined) {
      if (now !== undefined) {
        this.take(now);
      }
      return;
    }
    /* what was not written does not stay to be seen as if it was */
    this.waiting = [];
    if (why) {
      this.host.problems.failed(this.item, `The picture was not changed: ${why}.`);
    }
    const back = this.shown === undefined ? undefined : remembered.get(this.shown);
    if (back) {
      this.become(back, undefined, true);
    } else {
      this.shown = undefined;
    }
    if (now !== undefined) {
      this.take(now);
    }
  }
  /* puts one change into the file; answers why it was not, empty where the page said so already */
  private async write({ to, label }: Waiting): Promise<string | undefined> {
    const { host, item } = this;
    const text = await this.making.write(to);
    if (text.length > this.most) {
      return 'it would be too large to send to the one who shares it';
    }
    remember(text, to);
    /* what it was made from: where the file is another by now, whoever changed it keeps that */
    const before = this.shown;
    if (text === before) {
      return undefined;
    }
    let changed = false as boolean;
    const written = await host.shell.editSeveral(() => {
      changed = (host.hierarchy.doc<string>(item) ?? '') !== before;
      return changed ? undefined : [{ item, doc: text }];
    }, label);
    if (!written) {
      return changed ? 'its file was changed meanwhile' : '';
    }
    [this.latest, this.shown] = [text, text];
    return undefined;
  }
}

const sessions = new Map<string, Session>();
/** The image of an item this page works on, where it was opened. */
export const sessionNow = (item: Pick<Item, 'id'>): Session | undefined => sessions.get(item.id);
/** The image of an item, opened with what reads and writes a picture. */
export function sessionOf(host: ToolHost, item: Item, making: Making): Session {
  let session = sessions.get(item.id);
  if (!session) {
    sessions.set(item.id, (session = new Session(host, item, making)));
  }
  return session;
}
