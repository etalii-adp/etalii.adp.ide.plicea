/* Reads a document of the project for an evaluation, whichever of the three it is, from its bytes. */
import { readPdf } from '../../../../../libraries/library-pdf-reader/0.0.1/public';
import { blocksOfPages } from './pdf';
import { type Source, typeOfPath } from './source';
import { readText } from './text';

/** The document at a path from its bytes; a mistake is thrown in words a person reads. */
export async function readSource(path: string, bytes: Uint8Array): Promise<Source> {
  const type = typeOfPath(path);
  if (!type) {
    throw new Error('only a document in Markdown (.md), HTML (.html) or PDF (.pdf) can be evaluated');
  }
  if (type === 'pdf') {
    const { pages } = await readPdf(bytes);
    return { type, blocks: blocksOfPages(pages), pages };
  }
  return readText(type, bytes);
}
