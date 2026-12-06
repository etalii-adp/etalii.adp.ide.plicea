/* Editor: documentation, Markdown shown as rich text. */
import { h } from 'preact';
import { TextEditor } from './tools-view.tsx';
import type { TextDocument } from './tools-document';
import { host } from '../../../common/tool/host';
import { draw, type Tool } from '../../../common/tool/kit';

export const view: Tool = (area, item) => {
  const doc = host.stores.project.content.doc<TextDocument>(item);
  if (doc === undefined) {
    host.documents.waiting(area, item);
    return;
  }
  draw(area, h(TextEditor, { key: item.id, item, html: doc?.html || undefined }));
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'rich'] as const;
