/* Editor: documentation, Markdown shown as rich text. */
import { h } from 'preact';
import { draw } from '../../../common/dom';
import { project } from '../../../common/tool/host';
import { waiting, type Tool } from '../../../common/tool/kit';
import { TextEditor } from './tools-view.tsx';
import type { TextDocument } from './tools-document';

export const view: Tool = (area, item) => {
  const doc = project.content.doc<TextDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
    return;
  }
  draw(area, h(TextEditor, { key: item.id, item, html: doc?.html || undefined }));
};

/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', 'rich'] as const;
