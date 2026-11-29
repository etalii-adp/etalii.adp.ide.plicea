/* Editor: documentation, Markdown shown as rich text. */
import { h } from 'preact';
import { draw } from '../../common/dom';
import { project } from '../storage';
import type { TextDocument } from '../types';
import { TextEditor } from './document.tsx';
import { waiting, type Tool } from './shared';

export const documentTool: Tool = (area, item) => {
  const doc = project.content.doc<TextDocument>(item);
  if (doc === undefined) {
    waiting(area, item);
    return;
  }
  draw(area, h(TextEditor, { key: item.id, item, html: doc?.html || undefined }));
};
