/* Generate visualization, of the context menu of a causal loop diagram's file and of its Visualize view: the diagram's
   flow page (flow-page/page.ts), made as the diagram is laid out on its canvas and saved by the browser as
   `NAME {yyyy-mm-dd hh.mm}.html`, a page that runs by itself in any browser. It is loaded the first time it is asked
   for, so that no page carries the template it does not use. */
import type { DeepReadonly, Item, ToolHost } from '../../../../core/client/common/tool/kit';
import type { CausalLoopDocument } from '../../knowledge-causal-loop/public';
import { flowPage, pageName } from './flow-page/page';
import { laidOut } from '../../knowledge-causal-loop/client/public';

/* how long the document of a file that was not opened yet is waited for */
const WAIT = 15_000;

/* the document of an item, waited for where it is on its way */
function documentOf(host: ToolHost, item: Item): Promise<DeepReadonly<CausalLoopDocument> | null> {
  const now = host.hierarchy.doc<CausalLoopDocument>(item);
  if (now !== undefined) return Promise.resolve(now);
  return new Promise(resolve => {
    const done = (doc: DeepReadonly<CausalLoopDocument> | null): void => {
      clearTimeout(timer);
      stop();
      resolve(doc);
    };
    const timer = setTimeout(() => done(null), WAIT);
    const stop = host.hierarchy.onArrive(() => {
      const doc = host.hierarchy.doc<CausalLoopDocument>(item);
      if (doc !== undefined) done(doc);
    });
  });
}

/* the flow page of a diagram, and the name it is saved by */
export function visualization(
  doc: DeepReadonly<CausalLoopDocument>,
  name: string,
  moment = new Date(),
): { file: string; page: string } {
  const { boxes, arrows } = laidOut(doc);
  const page = flowPage(
    doc,
    { middles: boxes.map(box => ({ x: box.x, y: box.y })), sides: arrows.map(drawn => drawn?.side) },
    name,
  );
  return { file: pageName(name.replace(/\.cld$/i, ''), moment), page };
}

/* makes the visualization of the diagram of an item and has the browser save it */
export async function visualize(host: ToolHost, item: Item, shown?: DeepReadonly<CausalLoopDocument>): Promise<void> {
  const doc = shown ?? (await documentOf(host, item));
  if (!doc) {
    host.shell.toast(`The causal loop diagram ${item.name} cannot be read, so it has no visualization.`);
    return;
  }
  if (!doc.variables.length) {
    host.shell.toast(`${item.name} has no variables yet: add some, and the arrows between them, to visualize it.`);
    return;
  }
  const { file, page } = visualization(doc, item.name);
  const address = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = file;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
  host.shell.toast(
    `The visualization of ${item.name} is saved as ${file}. Open it in a browser to watch the loops run.`,
  );
}
