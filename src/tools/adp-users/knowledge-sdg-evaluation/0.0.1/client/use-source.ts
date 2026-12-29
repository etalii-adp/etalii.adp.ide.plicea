/* The document an evaluation is about, read from the project: as text with its headings and paragraphs, and for a PDF
   file its pages as well, to draw them. It is read again where the evaluation names another. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { type OpenPdf, type PdfPage, openPdf } from '../../../../libraries/library-pdf-reader/0.0.1/client/public';
import { blocksOfPages } from '../format/reading/pdf';
import { type Source, typeOfPath } from '../format/reading/source';
import { readText } from '../format/reading/text';

export interface Reading {
  readonly path: string;
  readonly source?: Source;
  /* the PDF file, where the document is one */
  readonly file?: OpenPdf;
  /* why it cannot be read, in words */
  readonly refused?: string;
}

async function textsOf(file: OpenPdf): Promise<PdfPage[]> {
  const pages: PdfPage[] = [];
  for (let page = 1; page <= file.sizes.length; page++) {
    pages.push(await file.text(page));
  }
  return pages;
}

/** Reads the document at a path from the folder of the evaluation, and again where the path changes. */
export function useSource(host: ToolHost, item: Item, path: string): Reading {
  const [reading, setReading] = useState<Reading>({ path });
  useEffect(() => {
    const now = { left: false, file: undefined as OpenPdf | undefined };
    const say = (to: Omit<Reading, 'path'>): void => {
      if (!now.left) {
        setReading({ path, ...to });
      }
    };
    const read = async (): Promise<void> => {
      const type = typeOfPath(path);
      if (!type) {
        say({ refused: 'Only a document in Markdown (.md), HTML (.html) or PDF (.pdf) can be evaluated.' });
        return;
      }
      const bytes = await host.hierarchy.bytes(item, path);
      if (type !== 'pdf') {
        say({ source: readText(type, bytes) });
        return;
      }
      const file = await openPdf(bytes);
      if (now.left) {
        file.close();
        return;
      }
      now.file = file;
      const pages = await textsOf(file);
      say({ file, source: { type, pages, blocks: blocksOfPages(pages) } });
    };
    say({});
    if (path) {
      read().catch((error: unknown) => {
        say({ refused: error instanceof Error ? error.message : String(error) });
      });
    }
    return () => {
      now.left = true;
      now.file?.close();
    };
  }, [item.id, path]);
  return reading.path === path ? reading : { path };
}
