/* What a guest looks at that is no part of a document, as the host's page answers it (HostSide.asked): what a tool shows of
   an item from its service, as the history of a repository, where the tool lets guests look at it (ToolCall.looked), and
   the bytes of a file the document names, as the PDF file of a PDF document; and the tool of the item, where Plicea does
   not come with it, for a guest who agreed to run it. A guest changes nothing by asking. */
import { BYTES, type SharedForm, TOOL } from '../../../../ide/ide-collaboration/0.0.1/public';
import type { Item, SharedPage } from '../../../../../core/client/portal/tool/kit';
import { base64Of } from '../../../../../core/platform/texts/base64';

/** The largest file a guest is sent, in bytes. */
export const MOST_BYTES = 8 * 1024 * 1024;

/* the path a question for the bytes of a file names */
function pathIn(args: string): string {
  let read: unknown;
  try {
    read = JSON.parse(args);
  } catch {
    read = undefined;
  }
  const path = (read as { path?: unknown } | null | undefined)?.path;
  if (typeof path !== 'string') {
    throw new Error('No file is named.');
  }
  return path;
}

/** Answers what a guest asks of an item that is shared, whose document the host's page holds as doc. */
export async function answered(
  page: SharedPage,
  item: Item,
  { form, doc }: { form: SharedForm | undefined; doc: unknown },
  name: string,
  args: string,
): Promise<string> {
  if (name === BYTES) {
    const path = pathIn(args);
    if (!page.bytes || doc === undefined || !form?.bytes?.(doc).includes(path)) {
      throw new Error('The host does not share that file.');
    }
    const bytes = await page.bytes(item, path);
    if (bytes.length > MOST_BYTES) {
      throw new Error(`The file is larger than ${MOST_BYTES / 1024 / 1024} MB, and is not sent to guests.`);
    }
    return base64Of(bytes);
  }
  if (name === TOOL) {
    if (!page.toolSent) {
      throw new Error('The host does not share that.');
    }
    return page.toolSent(item.kind);
  }
  const cut = name.lastIndexOf('/');
  const tool = name.slice(0, Math.max(0, cut));
  if (!page.callForGuest || (tool && !item.tools?.includes(tool))) {
    throw new Error('The host does not share that.');
  }
  return page.callForGuest(item, tool, name.slice(cut + 1), args);
}
