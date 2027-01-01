/* Content: the stored form of each item, as the document its tool reads, and the text of the files beside the items. A
   document is asked for when a tool first needs it and kept until the backend says it changed. */
import { ContentChangesSchema } from '../gen/adp/storage/v1/content_pb';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import { fromBinary } from '@bufbuild/protobuf';
import { WrittenContent } from './content/content-write';

/* What the items of a project hold: their documents and the texts of their files, read when asked for and changed by
   commands. */
export class ContentStore extends WrittenContent {
  protected override apply(event: Event): void {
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
  protected override reload(): Promise<void> {
    this.docs.clear();
    this.files.clear();
    this.filesRead.clear();
    return Promise.resolve();
  }
}
