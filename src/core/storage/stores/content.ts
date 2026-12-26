/* Content: the stored form of each item, as the document its tool reads, and the text of the files beside the items. A
   document is asked for when a tool first needs it and kept until the backend says it changed. The documents of the
   ontology models are read with the project, because the hierarchy shows what they hold: the attributes and the places
   of the entity types. */
import { ignored, log } from '../../log';
import { fromBinary } from '@bufbuild/protobuf';
import { Refused } from '../backend';
import {
  formsReady,
  readDocument,
  textFormOf,
  writeDocument,
  type AdpDocument,
  type DocumentIdentity,
} from '../../loader/documents';
import type { TextForm } from '../../platform/disk';
import { insideFormOf } from '../../loader/service/insides';
import { Content, ContentChangesSchema, type Document } from '../gen/adp/storage/v1/content_pb';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import type { Link, ProjectCall } from '../link';
import { Listeners } from '../listeners';
import { SETTINGS_FILE } from '../rules';
import type {
  DeepReadonly,
  Done,
  FileState,
  FileText,
  Item,
  ItemInDocument,
  LinkableDocument,
  Writable,
} from '../views';
import type { CatalogueStore } from './catalogue';
import type { Query, SolutionStore } from './solution';
import { present } from '../../platform/present';

/* How the text of a document is what its tool reads: JSON, the text itself, or the file of a document that is an .adp
   of its own (project-format.md, section 11), whose first lines say what the item is and are not the tool's. */
/* how a document is held: JSON its tool reads, a text the code editor shows, an .adp of its own, or a text its tool
   reads as it is (a kind that says `text` of itself); or, where the file is YAML of what its tool reads, the form that
   reads and writes that text (src/core/disk/yaml-document.ts) */
type Form = 'json' | 'text' | 'adp' | 'plain' | TextForm<AdpDocument>;
interface Held extends FileState {
  revision: number;
  text: string;
  /* the form the text was read as */
  form: Form;
  parsed: unknown;
  /* what an .adp of its own says the item is: what the tool writes is put under it */
  identity?: DocumentIdentity;
}
/* a file that could not be read says why, in the words it was refused with, and nothing is changed in it */
const unread = (error: unknown): FileState => ({
  notText: error instanceof Error ? error.message : String(error),
  readOnly: true,
  version: '',
  editable: false,
});

const hold = (doc: { revision: number; text: string } & Partial<FileState>, form: Form): Held => {
  let parsed: unknown = null;
  let identity: DocumentIdentity | undefined;
  if (form === 'json' && doc.text) {
    try {
      parsed = JSON.parse(doc.text);
    } catch (error) {
      /* not a document a tool can read: it shows as empty */
      log.debug('storage/stores/content', 'An error was let go', error);
    }
  }
  if (typeof form === 'object' && doc.text.trim()) {
    try {
      parsed = form.read(doc.text);
    } catch (error) {
      /* a file that cannot be read whole is no document: nothing of it is shown, and nothing is written over it */
      log.debug('storage/stores/content', 'An error was let go', error);
    }
  }
  if (form === 'plain') {
    parsed = doc.text;
  }
  if (form === 'adp') {
    /* a file that cannot be read whole is no document: nothing of it is shown, and nothing is written over it */
    const read = readDocument(doc.text);
    if (!('error' in read)) {
      ({ identity, document: parsed } = read);
    }
  }
  return {
    revision: doc.revision,
    text: doc.text,
    form,
    parsed,
    identity,
    notText: doc.notText ?? '',
    readOnly: doc.readOnly ?? false,
    version: doc.version ?? '',
    editable: doc.editable ?? false,
    notWritten: doc.notWritten ?? '',
  };
};

/* What the items of a project hold: their documents and the texts of their files, read when asked for and changed by
   commands. */
export class ContentStore {
  revision = 0;
  private readonly docs = new Map<string, Held>();
  private readonly files = new Map<string, FileText>();
  /* the change of the storage each file's text was read after: one read before the last change may be another now */
  private readonly filesRead = new Map<string, number>();
  private filesChanged = 0;
  private readonly asked = new Set<string>();
  /* the documents held whose tool's form is on its way to the page (etalii.adp spec 116, part I) */
  private readonly formComing = new Set<string>();
  /* what is on its way, by what was asked: done when it is here or could not be read */
  private readonly onItsWay = new Map<string, Promise<void>>();
  /* the documents that changed again while they were being read again */
  private readonly late = new Set<string>();
  private readonly arrivals = new Listeners();
  private arrived = false;
  /* done when the documents of the models that were being read are here */
  private reading: Promise<void> = Promise.resolve();

  private readonly call: ProjectCall;
  private readonly ask: ProjectCall;

  constructor(
    private readonly link: Link,
    projectId: string,
    private readonly solution: SolutionStore,
    private readonly catalogue: CatalogueStore,
  ) {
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

  /* reads the documents the hierarchy shows: those of the ontology models, wherever they are */
  async load(): Promise<void> {
    /* where no kind is a model, as in a real workspace until its tool reads real files, nothing is read ahead */
    if (!this.query().kinds?.length) {
      return;
    }
    const models = await this.solution.find(this.query());
    /* a model's level and its document are read side by side; a document that is on its way already is waited for */
    this.refresh();
    await Promise.all([...models.map(model => this.solution.expand(model, this)), this.reading]);
    this.show();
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
     refused as written on what changed meanwhile. So what changes a document waits for this first. Without an item it
     is done when no document is on its way. */
  async settled(item?: Item): Promise<void> {
    /* a file beside the items is asked by its owner and its path, a document by its item */
    const reading = (): Array<Promise<void>> =>
      item
        ? [this.onItsWay.get(item.id)].filter(one => one !== undefined)
        : [...this.onItsWay].filter(([key]) => !key.includes('/')).map(([, one]) => one);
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

  /* Writes an item's document. touched names the item that shows as changed when it is not the one that holds the
     document, as an entity type inside its model. When somebody else wrote in between, it is refused and the document
     is read again. A document that is a real file, which has a version, is written as a person would write it: one
     thing to a line and a line end at its end, so that a change is the lines that changed and no other. A document
     that is an .adp of its own is written in the form of its file, under what the file says the item is. */
  /* collaborated: written for a collaboration (spec 102), which keeps its steps itself, and no command of the history */
  async write(item: Item, doc: unknown, touched?: Item, collaborated = false): Promise<Done> {
    const { held, form, text } = this.written(item, doc);
    try {
      const written = await this.call(Content.method.write, {
        itemId: item.id,
        baseRevision: held?.revision ?? 0,
        baseVersion: held?.version ?? '',
        text,
        touchedId: touched?.id ?? '',
        collaborated,
      });
      /* What was written to a file is what is held, so nobody is shown the document from before it in between, and
         what is written next is written on this. What was read meanwhile is no newer: it was asked before this was
         answered. */
      const now = this.docs.get(item.id) ?? held;
      if (now && written.version) {
        this.docs.set(item.id, { ...hold({ ...now, text }, form), version: written.version });
      }
      return written;
    } catch (error) {
      /* what was written on is no longer what is there: it is read again, and the page is told when it is */
      if (error instanceof Refused && error.code === 'conflict') {
        this.readAnew([item]);
      }
      throw error;
    }
  }

  /* Writes the documents of several items as one command (spec 098, research R9): each on what is held of it, all of
     them or none, under the words the history shows for it, and taken back by one Undo. When somebody else wrote one
     of them in between, the whole is refused, nothing is written, and the documents are read again. */
  async writeSeveral(writes: ReadonlyArray<{ item: Item; doc: unknown }>, label = ''): Promise<Done> {
    const made = writes.map(({ item, doc }) => ({ item, ...this.written(item, doc) }));
    try {
      const written = await this.call(Content.method.writeSeveral, {
        label,
        documents: made.map(({ item, held, text }) => ({
          itemId: item.id,
          baseRevision: held?.revision ?? 0,
          baseVersion: held?.version ?? '',
          text,
        })),
      });
      /* what was written to the files is what is held, of every one of them, as after a write of one */
      for (const [at, { item, held, form, text }] of made.entries()) {
        const now = this.docs.get(item.id) ?? held;
        const version = written.versions[at];
        if (now && version) {
          this.docs.set(item.id, { ...hold({ ...now, text }, form), version });
        }
      }
      return written;
    } catch (error) {
      if (error instanceof Refused && error.code === 'conflict') {
        this.readAnew(made.map(one => one.item));
      }
      throw error;
    }
  }

  /* Writes texts as one command (etalii.adp spec 120): each the text of an item's document (item) or of a file beside
     the items (owner and path), over the version it was read as, all of them or none, under the words the history
     shows, taken back by one Undo. Where somebody else wrote one of them in between, the whole is refused, nothing is
     written, and what is held is read again. Answers the versions, in the order asked. */
  async writeTexts(
    writes: ReadonlyArray<
      { item: Item; text: string; version: string } | { owner: Item; path: string; text: string; version: string }
    >,
    label = '',
  ): Promise<readonly string[]> {
    try {
      const written = await this.call(Content.method.writeSeveral, {
        label,
        documents: writes.map(one =>
          'item' in one
            ? { itemId: one.item.id, baseVersion: one.version, text: one.text }
            : { ownerId: one.owner.id, path: one.path, baseVersion: one.version, text: one.text },
        ),
      });
      for (const [at, one] of writes.entries()) {
        const version = written.versions[at];
        if (!version) {
          continue;
        }
        if ('item' in one) {
          const held = this.docs.get(one.item.id);
          if (held) {
            this.docs.set(one.item.id, { ...(held as Held), text: one.text, version });
          }
        } else {
          const key = one.owner.id + '/' + one.path;
          const held = this.files.get(key);
          if (held) {
            this.files.set(key, { ...(held as FileText), text: one.text, version });
            this.filesRead.set(key, this.filesChanged);
          }
        }
      }
      return written.versions;
    } catch (error) {
      if (error instanceof Refused && error.code === 'conflict') {
        this.readAnew(writes.flatMap(one => ('item' in one ? [one.item] : [])));
      }
      throw error;
    }
  }

  /* what is held of an item's document, the form it has, and the text a document is written as */
  private written(item: Item, doc: unknown): { held: Held | undefined; form: Form; text: string } {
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
  /* documents that are no longer what the storage holds are let go and read again, and the page is told when they
     are there */
  private readAnew(items: readonly Item[]): void {
    for (const item of items) {
      this.docs.delete(item.id);
    }
    this.refresh();
    for (const item of items) {
      this.fetch(item.id, () =>
        this.readNow(item.id).then(doc => {
          this.keep(doc);
          this.show();
        }),
      );
    }
  }

  /* Saves the text of an item's document, or of a file beside the items, over the version it was read as, and
     answers the version that is there now. Refused with `conflict` where the file is another version by now: nothing
     is written then, and what is there is read with again(). */
  async save(item: Item, text: string, base: string, file?: { owner: Item; path: string }): Promise<string> {
    const { version } = file
      ? await this.call(Content.method.writeFile, { ownerId: file.owner.id, path: file.path, baseVersion: base, text })
      : await this.call(Content.method.write, { itemId: item.id, baseVersion: base, text, typed: true });
    /* what was written is what is held, so nobody is shown the text from before it in between */
    const held = file ? this.files.get(file.owner.id + '/' + file.path) : this.docs.get(item.id);
    if (file && held) {
      this.files.set(file.owner.id + '/' + file.path, { ...(held as FileText), text, version });
    } else if (held) {
      this.docs.set(item.id, { ...(held as Held), text, version });
    }
    return version;
  }
  /* the text of an item's document, or of a file beside the items, as it is now, with its version */
  async again(item: Item, file?: { owner: Item; path: string }): Promise<{ text: string; version: string }> {
    if (file) {
      return this.ask(Content.method.readFile, { ownerId: file.owner.id, path: file.path });
    }
    const doc = await this.read(item.id);
    return { text: doc.text, version: doc.version };
  }

  /* The items of every document of the project whose tool lets them be linked with items of other documents, each
     with how many documents hold its id: 2 or more is an item that is linked (Link, Edit › Link › Find Potential
     Duplicates). Read as the documents are now, every time it is asked. */
  async linkables(): Promise<LinkableDocument[]> {
    const read = await this.ask(Content.method.readLinkables, {});
    return read.documents.map(one => ({
      itemId: one.itemId,
      name: one.name,
      kind: one.kind,
      path: [...one.path],
      items: one.items.map(item => ({
        key: item.key,
        ...(item.id ? { id: item.id } : {}),
        name: item.name,
        path: [...item.path],
        ...(item.what ? { what: item.what } : {}),
        uses: item.uses,
      })),
    }));
  }
  /* Links items of several documents, each by its document's item and its key there, under one name: each takes the
     id of one that is linked already, or else that of the target, counted from 0. One command, which Undo takes back. */
  linkItems(items: readonly ItemInDocument[], name: string, target: number): Promise<Done & { id: string }> {
    return this.call(Content.method.link, {
      items: items.map(one => ({ itemId: one.itemId, key: one.key })),
      name,
      target,
    });
  }

  /* Unlinks items, each by its document's item and its key there, from the item they are linked into: they take one
     new id together, and the other documents keep theirs. One command, which Undo takes back. */
  unlinkItems(items: readonly ItemInDocument[]): Promise<Done & { id: string }> {
    return this.call(Content.method.unlink, { items: items.map(one => ({ itemId: one.itemId, key: one.key })) });
  }

  /* a picture a document of an item shows, by its address in it, that is a file of the project (spec 107) */
  picture(item: Item, address: string): Promise<{ bytes: Uint8Array; type: string }> {
    return this.ask(Content.method.readPicture, { itemId: item.id, path: address });
  }

  /* the bytes of a file of the project that the document of an item names by its path from the folder it is in, as a PDF
     document names its PDF file */
  async beside(item: Item, path: string): Promise<Uint8Array> {
    return (await this.ask(Content.method.readBeside, { itemId: item.id, path })).bytes;
  }
  /* the files of the project with an ending, each by its path from the folder the document of an item is in */
  async findBeside(item: Item, ending: string): Promise<string[]> {
    return [...(await this.ask(Content.method.findBeside, { itemId: item.id, ending })).paths];
  }
  /* adds a file to the folder the document of an item is in, one command, and answers its path from there */
  addBeside(item: Item, name: string, bytes: Uint8Array): Promise<Done & { path: string }> {
    return this.call(Content.method.addBeside, { itemId: item.id, name, bytes });
  }

  /* What Save As in a browser saves of an item, or of a file under it by its path from it: the files under it where it
     is a folder, by their paths from it */
  filesUnder(owner: Item, path: string): Promise<{ folder: boolean; files: Array<{ path: string; size: number }> }> {
    return this.ask(Content.method.listFiles, { ownerId: owner.id, path }).then(list => ({
      folder: list.folder,
      files: list.files.map(file => ({ path: file.path, size: Number(file.size) })),
    }));
  }
  /* the bytes of an item that is a file, or of a file under an item by its path from it, as they are on disk */
  async bytes(owner: Item, path: string): Promise<Uint8Array> {
    return (await this.ask(Content.method.readBytes, { ownerId: owner.id, path })).bytes;
  }

  /* those of some files under an item, by their paths from it, that git ignores */
  async ignored(owner: Item, paths: readonly string[]): Promise<readonly string[]> {
    return (await this.ask(Content.method.findIgnored, { ownerId: owner.id, paths: [...paths] })).paths;
  }

  private read(itemId: string): Promise<Document> {
    return this.ask(Content.method.read, { itemId });
  }
  /* Done once the page has the form of the item's kind, where its tool's form comes when a document of it is first
     read (etalii.adp spec 116, part I), with what keeps its tool from reading one; nothing where they are here. */
  private ready(itemId: string): Promise<void> | undefined {
    const item = this.solution.byId(itemId);
    const type = item ? this.catalogue.kind(item.kind).type : undefined;
    return type ? formsReady([type]) : undefined;
  }
  private form(itemId: string): Form {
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
  private keep(doc: Document): boolean {
    const was = this.docs.get(doc.itemId);
    if (was && was.revision > doc.revision) {
      return false;
    }
    this.docs.set(doc.itemId, hold(doc, this.form(doc.itemId)));
    /* a document of a kind whose form is not here yet is on its way until it is, and read again then */
    const waiting = this.ready(doc.itemId);
    if (waiting) {
      this.formComing.add(doc.itemId);
      void waiting.then(() => {
        this.formComing.delete(doc.itemId);
        const held = this.docs.get(doc.itemId);
        if (held) {
          this.docs.set(doc.itemId, hold(held, this.form(doc.itemId)));
        }
        this.show();
        this.link.took('Content');
        this.arrivals.tell();
      });
    }
    return !was || was.text !== doc.text;
  }
  private query(): Query {
    return { kinds: this.catalogue.kindsWhere(kind => !!insideFormOf(kind.type)) };
  }
  private models(): readonly Item[] {
    /* a search for no kind finds every item, and no item is a model then */
    if (!this.query().kinds?.length) {
      return [];
    }
    return this.solution.found(this.query(), false);
  }
  /* The level of every model is held open: its entity types are its children, and what its document says of them is
     shown on them. */
  private hold(): void {
    for (const model of this.models()) {
      if (!this.solution.held(model, this)) {
        this.link.busy(this.solution.expand(model, this));
      }
    }
  }

  private fetch(key: string, run: () => Promise<void>): void {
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

  private apply(event: Event): void {
    if (event.revision <= this.revision) {
      return;
    }
    /* Something that was told was missed where the number is not the next one. The first thing that is told has no
       number before it: the store listens from before it reads a document, so nothing it holds is older than that,
       whatever number the storage is at by then. */
    const gap = this.revision !== 0 && event.revision !== this.revision + 1;
    const changes = fromBinary(ContentChangesSchema, event.changes);
    this.revision = event.revision;
    /* a file's text follows from the items, so any change may have changed it: each is read again when it is asked
       for, and shows what it held until then */
    this.filesChanged++;
    if (changes.allStale || gap) {
      this.docs.clear();
      for (const id of this.asked) {
        this.late.add(id);
      }
    } else {
      for (const id of changes.stale) {
        this.outdated(id);
      }
    }
    for (const doc of changes.written) {
      this.keep(doc);
    }
    this.show();
    this.refresh();
  }
  /* A document that is no longer what the storage holds is let go, and is read when somebody asks for it. One that
     a tool reads from a real file goes on showing what it held until the file was read again, so that a tool does not
     go blank for a moment each time its own file is written; the page is told when it is there. */
  private outdated(id: string): void {
    /* what is on its way may be from before this change, whether or not anything is held of it yet */
    const coming = this.asked.has(id);
    if (coming) {
      this.late.add(id);
    }
    const held = this.docs.get(id);
    if (!held?.version || this.form(id) === 'text') {
      this.docs.delete(id);
      return;
    }
    if (!coming) {
      this.fetch(id, () => this.readAgain(id));
    }
  }
  /* Reads a document until what was read is what the storage holds: one that changed while it was being read, by this
     page or by anybody, is read once more, so that what is held in the end is never an older one. A change is told
     before the answer to what caused it, so what this page wrote itself is among them. */
  private async readNow(id: string): Promise<Document> {
    for (;;) {
      this.late.delete(id);
      const doc = await this.read(id);
      if (!this.late.delete(id)) {
        return doc;
      }
    }
  }
  private async readAgain(id: string): Promise<void> {
    try {
      this.keep(await this.readNow(id));
    } catch {
      this.late.delete(id);
      this.docs.delete(id);
    }
  }
  private async reload(): Promise<void> {
    this.docs.clear();
    this.files.clear();
    this.filesRead.clear();
    await this.load();
  }
  /* reads again what the hierarchy shows and is no longer held; the page is told when that changed what it shows */
  private refresh(): void {
    const missing = this.models().filter(model => !this.docs.has(model.id) && !this.asked.has(model.id));
    if (!missing.length) {
      return;
    }
    for (const model of missing) {
      this.asked.add(model.id);
    }
    const read = Promise.all(
      missing.map(model =>
        this.read(model.id)
          .then(
            doc => this.keep(doc),
            () => false,
          )
          .finally(() => this.asked.delete(model.id)),
      ),
    ).then(changed => {
      const before = this.shown();
      this.show();
      if (changed.some(Boolean) && before !== this.shown()) {
        this.link.tell();
      }
    });
    this.reading = Promise.all([this.reading, read]).then(() => undefined);
  }

  /* puts what the documents of the models say onto the items, as the form of their kind says (an ontology model: its
     relations, and on each entity type its attributes and its place) */
  private show(): void {
    for (const model of this.models() as Array<Writable<Item>>) {
      const doc = this.docs.get(model.id)?.parsed;
      if (doc === undefined) {
        continue;
      }
      insideFormOf(this.catalogue.kind(model.kind).type)?.shown(doc, model, id => this.solution.byId(id));
    }
  }
  private shown(): string {
    return this.models()
      .map(model => this.docs.get(model.id)?.text ?? '')
      .join('\u0000');
  }
}
