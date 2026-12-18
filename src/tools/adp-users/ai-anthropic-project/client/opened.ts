/* The Claude Project Viewer: the item's file names the Claude project it shows (document.ts); a new one names none,
   and the viewer shows nothing but where a project is chosen until one is. */
import { h } from 'preact';
import { draw, type Tool } from '../../../../core/client/common/tool/kit';
import { chosenOf, type ClaudeProjectDocument } from '../document';
import { keySet, sourceOf } from './tool-settings';
import { ProjectView } from './opened.tsx';

export const view: Tool = (area, item, host) => {
  const doc = host.hierarchy.doc<ClaudeProjectDocument>(item);
  if (doc === undefined) {
    host.shell.waiting(area, item);
    return;
  }
  draw(
    area,
    h(ProjectView, {
      key: item.id,
      host,
      item,
      chosen: chosenOf(typeof doc === 'string' ? doc : ''),
      keySet: keySet(host),
      source: sourceOf(host),
    }),
  );
};
