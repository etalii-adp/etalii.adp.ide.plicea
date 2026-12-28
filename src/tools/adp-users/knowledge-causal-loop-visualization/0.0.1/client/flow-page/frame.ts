/* The flow page as the Visualize view shows it in a frame: the same page (template.ts), served by Plicea as two files
   of its own, as the pages may run no script that is written inline (src/service/http.ts). The page is
   the template's HTML with its script loaded from flow-page.js, and the script is the template's with the diagram
   read from the address of the frame, `flow-page.html#<the page's data>`, where the template has it written in. Both
   are made from the template whenever Plicea is built (client/pages.ts), so that they cannot be out of step with it. */
import { TEMPLATE } from '../../format/flow-page/template';

/* where the template's script is, and the lines of it that are changed */
const OPEN = '<script>\n';
const CLOSE = '</script>\n';
const TITLE_MARKER = '/*FLOW_PAGE_TITLE*/';
const DATA_LINE = 'const DATA = /*FLOW_PAGE_DATA*/;\n';

/* the names of the two files, in the folder the pages of the tool are served from */
export const FRAME_PAGE = 'flow-page.html';
export const FRAME_SCRIPT = 'flow-page.js';

/* the parts of the template, as it is: its page before and after its one script, and the script */
function parts(): { before: string; script: string; after: string } {
  const open = TEMPLATE.indexOf(OPEN);
  const close = TEMPLATE.lastIndexOf(CLOSE);
  if (open < 0 || close < open || TEMPLATE.includes(OPEN, open + 1)) {
    throw new Error('The flow page has no one script of its own: its template changed.');
  }
  const script = TEMPLATE.slice(open + OPEN.length, close);
  if (script.split(DATA_LINE).length !== 2) {
    throw new Error('The flow page reads no data where it did: its template changed.');
  }
  return { before: TEMPLATE.slice(0, open), script, after: TEMPLATE.slice(close + CLOSE.length) };
}

/* the page of the frame: the template's, with its script loaded, and a title that the script sets */
export function framePage(): string {
  const { before, after } = parts();
  return `${before.replaceAll(TITLE_MARKER, 'Causal loop diagram')}<script src="${FRAME_SCRIPT}"></script>\n${after}`;
}

/* the script of the frame: the template's, reading the diagram and its title from the frame's address */
export function frameScript(): string {
  return parts().script.replace(
    DATA_LINE,
    [
      'const SHOWN = JSON.parse(decodeURIComponent(location.hash.slice(1)));',
      'const DATA = SHOWN.data;',
      'document.title = SHOWN.title;',
      'document.querySelector("h1").textContent = SHOWN.title;',
      '',
    ].join('\n'),
  );
}

/* the address part of the frame that carries a diagram: its data (page.ts, flowData) and its title */
export const frameHash = (data: string, title: string): string =>
  `#${encodeURIComponent(`{"data":${data},"title":${JSON.stringify(title)}}`)}`;
