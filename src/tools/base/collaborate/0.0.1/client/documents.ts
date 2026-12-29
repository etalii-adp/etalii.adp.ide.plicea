/* The documents a collaboration shares, as the host's page holds them and writes them (session.ts), whichever way the
   form of their kind says they are kept (src/core/platform/service/sharing.ts): the document as its tool reads it, the text
   of its file read as a document (`ofText`), or the document with files of its level (`files`). Nothing here draws or
   knows a network. */
import type { SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
import { mergedText } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { Item, SharedPage } from '../../../../../core/client/portal/tool/kit';
import { shortGuidOf } from '../../../../../core/platform/ids';

/* the most of the files of a level one document shares, in characters: what a message of the protocol can carry
   besides the rest; a file past it is shared as one whose text is not */
export const MOST_SHARED_FILES = 1_500_000;
/* a document with the files of its level it shares (forms.ts, `files`) */
interface WithFiles {
  text: unknown;
  files: Record<string, string | null>;
  /* the files the host's page cannot save, which nobody changes */
  unwritable: string[];
}

/** The documents of the items of a page. A document stays the same object while nothing of it changed. */
export class SharedDocuments {
  /* the document an item's text was last read as */
  private readonly texts = new Map<string, { text: string; doc: unknown }>();
  /* the document with its files, as last made */
  private readonly withFiles = new Map<string, { key: string; doc: WithFiles }>();

  private readonly page: SharedPage;

  constructor(page: SharedPage) {
    this.page = page;
  }

  /** the document of an item: undefined while any of it is on its way, or where it cannot be read */
  read(item: Item, form: SharedForm): unknown {
    if (form.ofText) {
      return this.ofText(item, form);
    }
    const doc = this.page.doc(item);
    return doc === undefined || !form.files ? doc : this.ofFiles(item, form, doc);
  }

  /** writes the document of an item for a collaboration, as no command of the history */
  async write(item: Item, form: SharedForm, doc: unknown): Promise<void> {
    if (form.ofText) {
      const text = form.fileText ? form.fileText(doc, this.page.text?.(item) ?? '') : String(doc);
      this.texts.set(item.id, { text, doc });
      await this.page.writeText?.(item, text);
      return;
    }
    if (form.files) {
      await this.writeFiles(item, doc as WithFiles);
      return;
    }
    await this.page.write(item, doc);
  }

  private ofText(item: Item, form: SharedForm): unknown {
    const text = this.page.text?.(item);
    if (typeof text !== 'string') {
      return undefined;
    }
    const held = this.texts.get(item.id);
    if (held?.text === text) {
      return held.doc;
    }
    /* a text that is no document now, as one that is being typed, is shared as it was until it is one again */
    const read = form.pageDoc(text);
    const doc = 'error' in read ? undefined : read.doc;
    this.texts.set(item.id, { text, doc });
    return doc;
  }

  private ofFiles(item: Item, form: SharedForm, doc: unknown): WithFiles | undefined {
    const owner = item.parent;
    const files: Record<string, string | null> = {};
    const unwritable: string[] = [];
    if (owner && this.page.file) {
      let waiting = false;
      let size = 0;
      for (const path of form.files?.(doc, owner.files ?? []) ?? []) {
        const read = this.page.file(owner, path);
        if (read === undefined) {
          waiting = true;
          continue;
        }
        const shared = !read.notText && size + read.text.length <= MOST_SHARED_FILES;
        files[path] = shared ? read.text : null;
        if (!read.writable) {
          unwritable.push(path);
        }
        if (shared) {
          size += read.text.length;
        }
      }
      if (waiting) {
        return undefined;
      }
    }
    const key = JSON.stringify([doc, files, unwritable]);
    let held = this.withFiles.get(item.id);
    if (held?.key !== key) {
      this.withFiles.set(item.id, (held = { key, doc: { text: doc, files, unwritable } }));
    }
    return held.doc;
  }
  /* writes what a collaboration changed of a document with files: its own text, and each file another changed */
  private async writeFiles(item: Item, doc: WithFiles): Promise<void> {
    if (doc.text !== this.page.doc(item)) {
      await this.page.write(item, doc.text);
    }
    const owner = item.parent;
    if (!owner) {
      return;
    }
    for (const [path, text] of Object.entries(doc.files)) {
      if (text !== null) {
        await saveShared(this.page, owner, path, text);
      }
    }
  }
}

/** Saves a file of an item for a collaboration, over the version the page holds of it. Where it is another by now, as when
    the host typed in it, what both changed is kept. */
export async function saveShared(page: SharedPage, owner: Item, path: string, text: string): Promise<void> {
  const read = page.file?.(owner, path);
  if (!read || !page.saveFile || read.notText || read.text === text) {
    return;
  }
  try {
    await page.saveFile(owner, path, text, read.version);
  } catch (error) {
    if ((error as { code?: unknown }).code !== 'conflict' || !page.fileNow) {
      throw error;
    }
    const now = await page.fileNow(owner, path);
    await page.saveFile(owner, path, mergedText(read.text, now.text, text), now.version);
  }
}

/* ---- the plain files of a level that is shared ------------------------------------------------------------------------ */

/* the kind a plain file is shared as: a file of source is one file of any ending, which is edited as text */
export const PLAIN_FILE = 'source-file';
/* the longest text of one that is shared, in characters */
export const MOST_PLAIN_TEXT = 400_000;
/* A file that is not shared though it is under what is: one that is hidden or in a folder that is, as .env and .git, and
   one that holds a key by its ending. What a person shares an area for is never one of these. */
const KEPT_BACK = /(?:^|\/)\.|(?:\.(?:pem|key|pfx|p12|jks|keystore|kdbx)$)/i;
export const sharesPath = (path: string): boolean => !KEPT_BACK.test(path) && path.length <= 400;

/** The id a plain file has, by the item it is under and its path from there: the one the page's Explorer gives it. */
export const plainIdOf = (ownerId: string, path: string): string =>
  path.split('/').reduce((id, name) => shortGuidOf(`file/${id}/${name}`), ownerId);
/** The id an item of the page is shared by: its own, or that of the plain file it is. */
export function sharedIdOf(item: Item): string {
  if (!item.pseudo) {
    return item.id;
  }
  const names: string[] = [];
  let at: Item = item;
  while (at.pseudo && at.parent) {
    names.unshift(at.name);
    at = at.parent;
  }
  return plainIdOf(at.id, names.join('/'));
}
