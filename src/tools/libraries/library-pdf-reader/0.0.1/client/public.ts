/* What a page shows a PDF file with (PDF.js, pdfjs-dist, Apache-2.0): its pages drawn on a canvas, and the text of each with
   its lines, paragraphs and sentences (../text.ts). PDF.js, the worker it reads a file in, and what only some files
   need of it (fonts a file names and does not hold, pictures in JPEG 2000 and JBIG2, colour profiles) are each loaded
   the first time a file asks for them. The worker is started from a blob, which the pages' content security policy
   allows, and nothing is fetched from anywhere. */
import type * as PdfJs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pageOf, type PdfPage } from '../text';
import { pieceOf, refusalOf, type PdfItem } from '../locate';
import { nth } from '../../../../../core/platform/present';

export {
  type PdfGiven,
  type PdfPiece,
  type PdfRange,
  type PdfPage,
  type PdfBox,
  type PdfQuote,
  sentencesIn,
  trimmed,
  pageOf,
  rangeAt,
  boxesOf,
} from '../text';
export { locate, quoteOf, findIn, PdfRefused, refusalOf, type PdfItem, pieceOf } from '../locate';

export interface PdfSize {
  readonly width: number;
  readonly height: number;
}
/* a drawing on its way: done answers whether it was finished */
export interface PdfDrawing {
  readonly done: Promise<boolean>;
  readonly cancel: () => void;
}
export interface OpenPdf {
  /* the size of every page, in points */
  readonly sizes: readonly PdfSize[];
  /* the text of a page, counted from 1, read once */
  readonly text: (page: number) => Promise<PdfPage>;
  /* draws a page on a canvas, whose size it sets: scale is how many of its pixels a point takes */
  readonly draw: (page: number, canvas: HTMLCanvasElement, scale: number) => PdfDrawing;
  readonly close: () => void;
}

type Bytes = Promise<{ default: Uint8Array }>;
/* The files PDF.js asks for by name, beside itself. esbuild hands a file imported as bytes over as a Uint8Array, which
   TypeScript has no type for. For Liberation Sans it is given Arimo, whose letters are as wide, under the SIL Open Font
   License: the Liberation Sans that comes with PDF.js is an older one under the GNU General Public License. */
// prettier-ignore
const BESIDE: Readonly<Record<string, () => Bytes>> = {
  // @ts-expect-error -- a file imported as bytes
  'openjpeg.wasm': () => import('pdfjs-dist/wasm/openjpeg.wasm', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'jbig2.wasm': () => import('pdfjs-dist/wasm/jbig2.wasm', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'qcms_bg.wasm': () => import('pdfjs-dist/wasm/qcms_bg.wasm', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitDingbats.pfb': () => import('pdfjs-dist/standard_fonts/FoxitDingbats.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitFixed.pfb': () => import('pdfjs-dist/standard_fonts/FoxitFixed.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitFixedBold.pfb': () => import('pdfjs-dist/standard_fonts/FoxitFixedBold.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitFixedBoldItalic.pfb': () => import('pdfjs-dist/standard_fonts/FoxitFixedBoldItalic.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitFixedItalic.pfb': () => import('pdfjs-dist/standard_fonts/FoxitFixedItalic.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitSerif.pfb': () => import('pdfjs-dist/standard_fonts/FoxitSerif.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitSerifBold.pfb': () => import('pdfjs-dist/standard_fonts/FoxitSerifBold.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitSerifBoldItalic.pfb': () => import('pdfjs-dist/standard_fonts/FoxitSerifBoldItalic.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitSerifItalic.pfb': () => import('pdfjs-dist/standard_fonts/FoxitSerifItalic.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'FoxitSymbol.pfb': () => import('pdfjs-dist/standard_fonts/FoxitSymbol.pfb', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'LiberationSans-Bold.ttf': () => import('@expo-google-fonts/arimo/700Bold/Arimo_700Bold.ttf', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'LiberationSans-BoldItalic.ttf': () => import('@expo-google-fonts/arimo/700Bold_Italic/Arimo_700Bold_Italic.ttf', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'LiberationSans-Italic.ttf': () => import('@expo-google-fonts/arimo/400Regular_Italic/Arimo_400Regular_Italic.ttf', { with: { type: 'bytes' } }),
  // @ts-expect-error -- a file imported as bytes
  'LiberationSans-Regular.ttf': () => import('@expo-google-fonts/arimo/400Regular/Arimo_400Regular.ttf', { with: { type: 'bytes' } }),
};

/* what hands PDF.js those files, made by it as it makes its own that fetches them */
class Beside {
  readonly fetch = async ({ filename }: { filename: string }): Promise<Uint8Array> => {
    const file = BESIDE[filename];
    if (!file) {
      throw new Error(`${filename} is not among what the PDF reader library has`);
    }
    return (await file()).default.slice();
  };
}

/* PDF.js, with the address its workers are started from */
let reading: Promise<typeof PdfJs> | undefined;
const reader = (): NonNullable<typeof reading> =>
  (reading ??= Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    // @ts-expect-error -- a file imported as bytes
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs', { with: { type: 'bytes' } }) as Bytes,
  ]).then(([pdf, worker]) => {
    pdf.GlobalWorkerOptions.workerSrc = URL.createObjectURL(
      new Blob([worker.default as BlobPart], { type: 'text/javascript' }),
    );
    return pdf;
  }));

/** Opens a PDF file from its bytes; refused (PdfRefused) where it is none, or is locked with a password. */
export async function openPdf(bytes: Uint8Array): Promise<OpenPdf> {
  const { getDocument, VerbosityLevel } = await reader();
  const asked = getDocument({
    /* PDF.js takes the bytes it is given for its own */
    data: new Uint8Array(bytes),
    verbosity: VerbosityLevel.ERRORS,
    useWorkerFetch: false,
    BinaryDataFactory: Beside,
  });
  let file: PdfJs.PDFDocumentProxy;
  const pages: PdfJs.PDFPageProxy[] = [];
  try {
    file = await asked.promise;
    for (let number = 1; number <= file.numPages; number++) {
      pages.push(await file.getPage(number));
    }
  } catch (error) {
    void asked.destroy();
    throw refusalOf(error);
  }
  const texts = new Map<number, Promise<PdfPage>>();
  const textOf = async (number: number): Promise<PdfPage> => {
    const page = nth(pages, number - 1);
    const viewport = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    const pieces = (items as PdfItem[]).filter(item => item.str).map(item => pieceOf(item, viewport.transform));
    return pageOf(number, viewport.width, viewport.height, pieces);
  };
  return {
    sizes: pages.map(page => {
      const { width, height } = page.getViewport({ scale: 1 });
      return { width, height };
    }),
    text: number => {
      let text = texts.get(number);
      if (!text) {
        texts.set(number, (text = textOf(number)));
      }
      return text;
    },
    draw: (number, canvas, scale) => {
      const page = nth(pages, number - 1);
      const viewport = page.getViewport({ scale });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const drawing = page.render({ canvas, viewport });
      return {
        done: drawing.promise.then(
          () => true,
          () => false,
        ),
        cancel: () => {
          drawing.cancel();
        },
      };
    },
    close: () => {
      void asked.destroy();
    },
  };
}
