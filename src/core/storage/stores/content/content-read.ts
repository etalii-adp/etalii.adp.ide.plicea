/* Holds the documents and files that were read, and asks for the ones that are missing. */
import { type Form, type Held, hold, unread } from '../hold';
import type { FileState, FileText } from '../../views/git';
import { Listeners } from '../../listeners';
import type { Link, ProjectCall } from '../../link';
import type { SolutionStore } from '../solution';
import type { CatalogueStore } from '../catalogue';
import type { Item, Writable } from '../../views';
import type { DeepReadonly } from '../../views/documents';
import { Refused } from '../../backend';
import { Content, type Document } from '../../gen/adp/storage/v1/content_pb';
import { type AdpDocument, formsReady, textFormOf, writeDocument } from '../../../loader/documents';
import { present } from '../../../platform/present';
import { SETTINGS_FILE } from '../../rules/names-and-paths';
import type { Query } from '../search';
import { insideFormOf } from '../../../loader/service/insides';
import { ignored } from '../../../log';
import type { Event } from '../../gen/adp/storage/v1/envelope_pb';

/** Holds the documents and files that were read, and asks for the ones that are missing. */
export abstract class ReadContent {
  protected abstract apply(event: Event): void;
  protected abstract reload(): Promise<void>;
  protected abstract hold(): void;
  protected abstract refresh(): void;
  revision = 0;
  protected readonly docs = new Map<string, Held>();
  protected readonly files = new Map<string, FileText>();
  /* the change of the storage each file's text was read after: one read before the last change may be another now */
  protected readonly filesRead = new Map<string, number>();
  protected filesChanged = 0;
  protected readonly asked = new Set<string>();
  /* the documents held whose tool's form is on its way to the page (etalii.adp spec 116, part I), each done when the
     form is here and the document was read with it */
  private readonly formComing = new Map<string, Promise<void>>();
  /* what is on its way, by what was asked: done when it is here or could not be read */
  private readonly onItsWay = new Map<string, Promise<void>>();
  /* the documents that changed again while they were being read again */
  protected readonly late = new Set<string>();
  private readonly arrivals = new Listeners();
  private arrived = false;
  /* done when the documents of the models that were being read are here */
  protected reading: Promise<void> = Promise.resolve();
  protected readonly call: ProjectCall;
  protected readonly ask: ProjectCall;
  protected readonly link: Link;
  protected readonly solution: SolutionStore;
  private readonly catalogue: CatalogueStore;
  constructor(link: Link, projectId: string, solution: SolutionStore, catalogue: CatalogueStore) {
    this.link = link;
    this.solution = solution;
    this.catalogue = catalogue;

    this.call = link.of(projectId);
    this.ask = link.of(projectId, true);
    link.listen(
      'Content',
      projectId,
      event => {
        this.apply(event);
      },
      () => this.reload(),
    );
    /* a model that arrives is held like the others, and its entity types are shown what its document says of them */
    solution.onArrived(() => {
      this.hold();
      this.show();
      this.refresh();
    });
  }
  /* An item's document as its tool reads it: undefined while it is on its way, null when nothing was written yet.
     Asking starts the reading; onArrive tells when it is there. */
  doc<T>(item: Item): DeepReadonly<T> | null | undefined {
    const held = this.heldOf(item.id);
    if (held) {
      return this.formComing.has(item.id) ? undefined : (held.parsed as DeepReadonly<T> | null);
    }
    this.fetch(item.id, () =>
      this.readNow(item.id).then(
        doc => {
          this.keep(doc);
        },
        /* what the storage refuses to read is not asked again and again: it is held as a file that is not opened */
        (error: unknown) => {
          if (!(error instanceof Refused)) {
            throw error;
          }
          this.docs.set(item.id, hold({ revision: 0, text: '', ...unread(error) }, 'text'));
        },
      ),
    );
    return undefined;
  }
  /* Done when the document of an item is no longer on its way: neither asked for and not here yet, nor being read
     again. A change of a real file is told before the file was read again, and what takes a change back is answered
     before that too: until then the document that is held is the one from before, and what is written on it is
     refused as written on what changed meanwhile. So what changes a document waits for this first. A document whose
     form is not here yet is on its way too: a change made of it before that would be made of an empty one, and take
     everything out of the file. Without an item it is done when no document is on its way. */
  async settled(item?: Item): Promise<void> {
    /* a file beside the items is asked by its owner and its path, a document by its item */
    const reading = (): Array<Promise<void>> =>
      item
        ? [this.onItsWay.get(item.id), this.formComing.get(item.id)].filter(one => one !== undefined)
        : [
            ...[...this.onItsWay].filter(([key]) => !key.includes('/')).map(([, one]) => one),
            ...this.formComing.values(),
          ];
    /* what is read again may be told once more meanwhile; a storage that goes on failing is not waited for forever */
    for (let times = 0, now = reading(); now.length && times < 8; times++, now = reading()) {
      await Promise.all(now);
    }
  }
  /* what an item's document is beside its text: why it is not opened, and whether an error keeps it from being
     changed; undefined while it is on its way */
  state(item: Item): FileState | undefined {
    this.doc(item);
    return this.docs.get(item.id);
  }
  /* what is held of an item's document beside its text, without asking for it: undefined where nobody asked yet */
  held(item: Item): FileState | undefined {
    return this.docs.get(item.id);
  }
  /* an item's stored form as the text an editor shows; undefined while it is on its way */
  text(item: Item): string | undefined {
    this.doc(item);
    return this.docs.get(item.id)?.text;
  }
  /* the text of a file beside the items, by the item it belongs to and its path from there; undefined while it is on
     its way */
  file(owner: Item, path: string, outdated = false): FileText | undefined {
    const key = owner.id + '/' + path;
    const held = this.files.get(key);
    if (held && this.filesRead.get(key) === this.filesChanged) {
      return held;
    }
    /* A file read before the last change is read again; asked for as outdated, it is given as it was until then, as a
       document is: a tool that draws from several files, as a score from the files it includes, would otherwise lose
       them all for a moment after every change anywhere, and read and draw itself again as each comes back. */
    const round = this.filesChanged;
    this.fetch(key, async () => {
      try {
        const file = await this.call(Content.method.readFile, {
          ownerId: owner.id,
          path,
        });
        this.files.set(key, {
          text: file.text,
          holds: file.holds,
          syntax: file.syntax,
          notText: file.notText,
          readOnly: file.readOnly,
          version: file.version,
          editable: file.editable,
        });
      } catch (error) {
        if (!(error instanceof Refused)) {
          throw error;
        }
        this.files.set(key, { text: '', holds: '', syntax: '', ...unread(error) });
      }
      this.filesRead.set(key, round);
    });
    return outdated ? held : undefined;
  }
  /* told when something that was asked for is there */
  onArrive(listener: () => void): () => void {
    return this.arrivals.add(listener);
  }
  /* what is held of an item's document, the form it has, and the text a document is written as */
  protected written(item: Item, doc: unknown): { held: Held | undefined; form: Form; text: string } {
    const held = this.heldOf(item.id);
    const form = this.form(item.id);
    /* A document is written to a file that says which kind it is. A real file that is a text has no document: so
       an .adp of its own that cannot be read, which no tool reads, and none writes over. */
    if (typeof doc !== 'string' && (form === 'adp' ? !held?.identity : form === 'text' && !!held?.version)) {
      throw new Refused('unreadable-document', `${item.name} cannot be read as it is. Nothing was written.`);
    }
    if (typeof form === 'object' && typeof doc !== 'string' && held?.text.trim() && held.parsed === null) {
      throw new Refused('unreadable-document', `${item.name} cannot be read as it is. Nothing was written.`);
    }
    const text =
      typeof doc === 'string'
        ? doc
        : typeof form === 'object'
          ? form.write(doc as AdpDocument, held?.text)
          : form === 'adp'
            ? writeDocument(
                present(present(held, 'held').identity, "present(held, 'held').identity"),
                doc as AdpDocument,
              )
            : held?.version
              ? JSON.stringify(doc, null, 2) + '\n'
              : JSON.stringify(doc);
    return { held, form, text };
  }
  protected read(itemId: string): Promise<Document> {
    return this.ask(Content.method.read, { itemId });
  }
  /* Done once the page has the form of the item's kind, where its tool's form comes when a document of it is first
     read (etalii.adp spec 116, part I), with what keeps its tool from reading one; nothing where they are here. */
  private ready(itemId: string): Promise<void> | undefined {
    const item = this.solution.byId(itemId);
    const type = item ? this.catalogue.kind(item.kind).type : undefined;
    return type ? formsReady([type]) : undefined;
  }
  protected form(itemId: string): Form {
    const item = this.solution.byId(itemId);
    const kind = item && this.catalogue.kind(item.kind);
    if (kind?.tool === 'code') {
      return 'text';
    }
    return kind?.text ? 'plain' : (textFormOf(kind?.type ?? '') ?? (kind?.stored === SETTINGS_FILE ? 'adp' : 'json'));
  }
  /* What is held of an item's document, read as the form its item has now. An item is of another kind when its file
     says so: a table whose file could not be read is a text, and a table again once the file is put right. What was
     held as the one is then read as the other from its text, whichever of the two the page was told of first. */
  private heldOf(itemId: string): Held | undefined {
    const held = this.docs.get(itemId);
    if (!held) {
      return undefined;
    }
    const form = this.form(itemId);
    if (held.form === form) {
      return held;
    }
    const now = hold(held, form);
    this.docs.set(itemId, now);
    return now;
  }
  protected keep(doc: Document): boolean {
    const was = this.docs.get(doc.itemId);
    if (was && was.revision > doc.revision) {
      return false;
    }
    this.docs.set(doc.itemId, hold(doc, this.form(doc.itemId)));
    /* a document of a kind whose form is not here yet is on its way until it is, and read again then */
    const waiting = this.ready(doc.itemId);
    if (waiting) {
      const read = waiting.then(() => {
        this.formComing.delete(doc.itemId);
        const held = this.docs.get(doc.itemId);
        if (held) {
          this.docs.set(doc.itemId, hold(held, this.form(doc.itemId)));
        }
        this.show();
        this.link.took('Content');
        this.arrivals.tell();
      });
      this.formComing.set(doc.itemId, read);
    }
    return !was || was.text !== doc.text;
  }
  protected query(): Query {
    return { kinds: this.catalogue.kindsWhere(kind => !!insideFormOf(kind.type)) };
  }
  protected models(): readonly Item[] {
    /* a search for no kind finds every item, and no item is a model then */
    if (!this.query().kinds?.length) {
      return [];
    }
    return this.solution.found(this.query(), false);
  }
  protected fetch(key: string, run: () => Promise<void>): void {
    if (this.asked.has(key)) {
      return;
    }
    this.asked.add(key);
    const here = run()
      .catch(ignored('storage/stores/content'))
      .finally(() => {
        this.asked.delete(key);
        this.onItsWay.delete(key);
        if (this.arrived) {
          return;
        }
        this.arrived = true;
        queueMicrotask(() => {
          this.arrived = false;
          this.arrivals.tell();
        });
      });
    this.onItsWay.set(key, here);
  }
  /* Reads a document until what was read is what the storage holds: one that changed while it was being read, by this
     page or by anybody, is read once more, so that what is held in the end is never an older one. A change is told
     before the answer to what caused it, so what this page wrote itself is among them. */
  protected async readNow(id: string): Promise<Document> {
    for (;;) {
      this.late.delete(id);
      const doc = await this.read(id);
      if (!this.late.delete(id)) {
        return doc;
      }
    }
  }
  /* puts what the documents of the models say onto the items, as the form of their kind says (an ontology model: its
     relations, and on each entity type its attributes and its place) */
  protected show(): void {
    for (const model of this.models() as Array<Writable<Item>>) {
      const doc = this.docs.get(model.id)?.parsed;
      if (doc === undefined) {
        continue;
      }
      insideFormOf(this.catalogue.kind(model.kind).type)?.shown(doc, model, id => this.solution.byId(id));
    }
  }
  protected shown(): string {
    return this.models()
      .map(model => this.docs.get(model.id)?.text ?? '')
      .join('\u0000');
  }
}
