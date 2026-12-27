/* Reads the text of a whole PDF file, for the checks and the agent. PDF.js reads it where the code runs, in the program or
   in the online version of Plicea, with no worker of its own, and draws nothing here. */
import type * as PdfJs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pageOf, type PdfPage } from './text';
import { pieceOf, refusalOf, type PdfItem } from './locate';

/* PDF.js, taken the first time a file is read, so that a program that reads none starts without it. It is given the part
   that reads a file, which it would start a worker for otherwise. */
let taking: Promise<typeof PdfJs> | undefined;
/* oxlint-disable eslint/no-console -- the console is only kept from what PDF.js says of a canvas it does not need */
async function take(): Promise<typeof PdfJs> {
  /* PDF.js says that it finds nothing to draw with in a program, which nothing here does */
  const said = console.warn;
  console.warn = (...words: unknown[]): void => {
    if (!/@napi-rs\/canvas|Cannot polyfill/.test(String(words[0]))) {
      said(...words);
    }
  };
  try {
    // @ts-expect-error -- the part of PDF.js that reads the file has no types: it is handed over as it is
    const worker: unknown = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= worker;
    return await import('pdfjs-dist/legacy/build/pdf.mjs');
  } finally {
    console.warn = said;
  }
}

/* oxlint-enable eslint/no-console */

export interface PdfText {
  readonly pages: readonly PdfPage[];
}

/* the files read last, by what tells them apart, since the checks and the agent ask for one again and again */
const MOST_KEPT = 4;
const kept = new Map<string, Promise<PdfText>>();
/* a file by its size and a sum over all its bytes (FNV-1a) */
function markOf(bytes: Uint8Array): string {
  let sum = 0x811c9dc5;
  for (const byte of bytes) {
    sum = Math.imul(sum ^ byte, 0x01000193);
  }
  return `${bytes.length}-${sum >>> 0}`;
}

async function read(bytes: Uint8Array): Promise<PdfText> {
  const { getDocument, VerbosityLevel } = await (taking ??= take());
  const asked = getDocument({
    /* PDF.js takes the bytes it is given for its own, and takes no Buffer */
    data: new Uint8Array(bytes),
    verbosity: VerbosityLevel.ERRORS,
    useWorkerFetch: false,
    useSystemFonts: false,
    disableFontFace: true,
  });
  try {
    const file = await asked.promise;
    const pages: PdfPage[] = [];
    for (let number = 1; number <= file.numPages; number++) {
      const page = await file.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      pages.push(
        pageOf(
          number,
          viewport.width,
          viewport.height,
          (items as PdfItem[]).filter(item => item.str).map(item => pieceOf(item, viewport.transform)),
        ),
      );
      page.cleanup();
    }
    return { pages };
  } catch (error) {
    throw refusalOf(error);
  } finally {
    await asked.destroy();
  }
}

/** The text of every page of a PDF file; refused (PdfRefused) where it is none, or is locked. */
export function readPdf(bytes: Uint8Array): Promise<PdfText> {
  const mark = markOf(bytes);
  const was = kept.get(mark);
  if (was) {
    kept.delete(mark);
    kept.set(mark, was);
    return was;
  }
  const reading = read(bytes);
  kept.set(mark, reading);
  while (kept.size > MOST_KEPT) {
    kept.delete(kept.keys().next().value ?? '');
  }
  return reading;
}
