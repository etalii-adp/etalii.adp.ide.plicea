/* Writes documents and files, and reads again what changed. */
import type { KindName } from '../../../platform/shapes';
import type { Item } from '../../views';
import type { Done, ItemInDocument, LinkableDocument } from '../../views/documents';
import { Content } from '../../gen/adp/storage/v1/content_pb';
import { type Held, hold } from '../hold';
import { Refused } from '../../backend';
import type { FileText } from '../../views/git';
import { ReadContent } from './content-read';

/** Writes documents and files, and reads again what changed. */
export abstract class WrittenContent extends ReadContent {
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
            this.docs.set(one.item.id, { ...held, text: one.text, version });
          }
        } else {
          const key = one.owner.id + '/' + one.path;
          const held = this.files.get(key);
          if (held) {
            this.files.set(key, { ...held, text: one.text, version });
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
      kind: one.kind as KindName,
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
  protected async readAgain(id: string): Promise<void> {
    try {
      this.keep(await this.readNow(id));
    } catch {
      this.late.delete(id);
      this.docs.delete(id);
    }
  }
  /* reads again what the hierarchy shows and is no longer held; the page is told when that changed what it shows */
  protected override refresh(): void {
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
}
