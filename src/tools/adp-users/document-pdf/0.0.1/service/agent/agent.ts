/* What a PDF document offers the agent a person set (src/core/platform/service/agent.ts): which PDF file it shows and what
   is marked in it, and the functions that read the pages, find words in them, and mark, rename and take away passages.
   A passage that is marked is an item, which the agent links with items of other documents by link_items. A quote is
   held to what the file says before it is marked. The PDF file is read beside the document and never changed. */
import type { AgentFiles, AgentForm, AgentFunction, AgentContext } from '../../../../../../core/platform/service/agent';
import {
  agentFunction,
  copyOf,
  importEach,
  MOST_IMPORTED,
  namedIn,
  numberArg,
  refusedSaid,
  textArg,
  withMeta,
} from '../../../../../../core/platform/service/agent-kit';
import {
  findIn,
  locate,
  rangeAt,
  readPdf,
  type PdfPage,
  type PdfText,
} from '../../../../../libraries/library-pdf-reader/0.0.1/public';
import { KIND_LABELS, markPassage, removePassages } from '../../client/operations';
import type { PassageKind, PdfDocument } from '../../document';
import { isPdfDocument } from '../collaborate/objects';
import { form } from '../../disk/disk';
import { meta } from './meta';
import { nth } from '../../../../../../core/platform/present';

type Doc = PdfDocument;
type Args = Readonly<Record<string, unknown>>;

/* the most letters of pages and the most places one call answers */
const MOST_READ = 40_000;
const MOST_FOUND = 50;
/* the largest PDF file the agent is shown as it is, in bytes and in pages; it reads the words of a larger one */
const MOST_SHOWN_MB = 8;
const MOST_SHOWN_PAGES = 100;

/* the text of the PDF file a document names, read before a function runs */
async function readFor(path: string, files: AgentFiles): Promise<PdfText> {
  if (!path) {
    throw new Error('The document shows no PDF file yet: set one with set_pdf.');
  }
  try {
    return await readPdf(await files.bytes(path));
  } catch (error) {
    throw new Error(`"${path}" cannot be read: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}
/* the PDF file itself with the number of its pages, for a model to look at */
async function showable(path: string, files: AgentFiles): Promise<{ bytes: Uint8Array; pages: number }> {
  /* pages are read from a copy, as the reader keeps what it is given */
  const { pages } = await readFor(path, files);
  const bytes = await files.bytes(path);
  if (bytes.length > MOST_SHOWN_MB * 1024 * 1024 || pages.length > MOST_SHOWN_PAGES) {
    throw new Error(
      `"${path}" is too large to be shown: ${MOST_SHOWN_MB} MB and ${MOST_SHOWN_PAGES} pages at most. Read its words with read_pages.`,
    );
  }
  return { bytes, pages: pages.length };
}
const pagesOf = (context: AgentContext | undefined): readonly PdfPage[] => (context?.prepared as PdfText).pages;
/* a function that reads the PDF file the document names */
const reading = (
  name: string,
  description: string,
  properties: Parameters<typeof agentFunction>[2],
  required: readonly string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({
  ...agentFunction<Doc>(name, description, properties, required, run),
  prepares: (doc, _args, files) => readFor(doc.pdf, files),
});

const passageNamed = (doc: Doc, named: string): number =>
  namedIn(
    doc.passages,
    named,
    'passage',
    one => one.id,
    one => one.name,
  );

/* What the agent is told of the document: the PDF file it shows and its passages, or that it shows none. */
export function describe(doc: Doc): string {
  if (!doc.pdf) {
    return 'It shows no PDF file yet: set one with set_pdf.';
  }
  return [
    `It shows the PDF file "${doc.pdf}". Read its text with read_pages, look for words with find_text, or see its pages with view_pdf.`,
    '',
    `Marked passages (${doc.passages.length}), each with its id, its page and what it says:`,
    ...(doc.passages.length
      ? doc.passages.map(
          one =>
            `- "${one.name}" (id ${one.id}, ${KIND_LABELS[one.kind].toLowerCase()} on page ${one.page}): ${JSON.stringify(one.quote)}`,
        )
      : ['- none yet']),
  ].join('\n');
}

/* a page of the file by its number, refused where it has none of it */
function pageArg(pages: readonly PdfPage[], args: Args, name: string): number | undefined {
  const page = numberArg(args, name, true);
  if (page !== undefined && !pages.some(one => one.number === page)) {
    throw new Error(`${name} is a page from 1 to ${pages.length}.`);
  }
  return page;
}

/* marks one passage by its quote, and answers what it is called and where it is */
function mark(doc: Doc, pages: readonly PdfPage[], entry: Args): { id: string; page: number } {
  const quote = textArg(entry, 'quote');
  const page = pageArg(pages, entry, 'page');
  const at = locate(page === undefined ? pages : pages.filter(one => one.number === page), { page: page ?? 1, quote });
  const on = pages.find(one => one.number === at?.page);
  if (!at || !on) {
    throw new Error(
      `${page === undefined ? 'no page says' : `page ${page} does not say`} "${quote.slice(0, 80)}"; quote it as read_pages answers it, within one page`,
    );
  }
  const extend = entry.extend;
  const ranges = extend === 'sentence' ? on.sentences : extend === 'paragraph' ? on.paragraphs : undefined;
  const range = (ranges && rangeAt(ranges, at.from)) ?? at;
  const whole = (list: PdfPage['sentences']): boolean =>
    list.some(one => one.from === range.from && one.to === range.to);
  const kind: PassageKind = whole(on.sentences) ? 'sentence' : whole(on.paragraphs) ? 'paragraph' : 'text';
  const id = markPassage(doc, on, range, kind, textArg(entry, 'name', true) || undefined);
  return { id, page: on.number };
}

const PASSAGE = {
  type: 'string',
  description: 'The passage, by its id, or by its name where no other has that name.',
} as const;

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  {
    ...agentFunction<Doc>(
      'set_pdf',
      'Sets the PDF file the document shows. It has to be a file of the project already.',
      {
        path: {
          type: 'string',
          minLength: 5,
          maxLength: 1024,
          description:
            'The path of the PDF file from the folder the document is in, as "Policy.pdf", or "../contracts/Policy.pdf" for one in another folder.',
        },
      },
      ['path'],
      (before, args, context) => {
        const doc = copyOf(before);
        doc.pdf = textArg(args, 'path').replace(/\\/g, '/');
        return {
          document: doc,
          said: `It shows "${doc.pdf}", of ${pagesOf(context).length} pages.`,
          label: 'Set PDF file',
        };
      },
    ),
    prepares: (_doc, args, files) => readFor(textArg(args, 'path').replace(/\\/g, '/'), files),
  },
  reading(
    'read_pages',
    `Reads the text of pages of the PDF, each paragraph on a line of its own. It answers ${MOST_READ} letters at most, and says which page to go on from.`,
    {
      from: { type: 'integer', minimum: 1, description: 'The first page, counted from 1; the first where not given.' },
      to: { type: 'integer', minimum: 1, description: 'The last page; the last of the file where not given.' },
    },
    [],
    (_doc, args, context) => {
      const pages = pagesOf(context);
      const from = pageArg(pages, args, 'from') ?? 1;
      const to = Math.min(numberArg(args, 'to', true) ?? pages.length, pages.length);
      const said: string[] = [];
      let letters = 0;
      for (const page of pages.slice(from - 1, to)) {
        if (letters && letters + page.text.length > MOST_READ) {
          said.push(`The rest is not read here: go on from page ${page.number}.`);
          break;
        }
        letters += page.text.length;
        said.push(`Page ${page.number} of ${pages.length}:\n${page.text || '(no text: it may be a picture)'}`);
      }
      return { said: said.join('\n\n') || 'There is no such page.' };
    },
  ),
  reading(
    'find_text',
    `Finds words in the PDF, whatever their capitals, and answers the sentence of each place with its page, ${MOST_FOUND} at most.`,
    { words: { type: 'string', minLength: 1, maxLength: 200, description: 'The words, as they stand together.' } },
    ['words'],
    (_doc, args, context) => {
      const pages = pagesOf(context);
      const words = textArg(args, 'words');
      const found = findIn(pages, words);
      if (!found.length) {
        return { said: `No page says "${words}".` };
      }
      const said = found.slice(0, MOST_FOUND).map(one => {
        const page = nth(pages, one.page - 1);
        const { from, to } = rangeAt(page.sentences, one.from) ?? one;
        return `- page ${one.page}: ${page.text.slice(from, to)}`;
      });
      return {
        said: `${found.length} places say "${words}"${found.length > MOST_FOUND ? `, of which the first ${MOST_FOUND}` : ''}:\n${said.join('\n')}`,
      };
    },
  ),
  {
    ...agentFunction<Doc>(
      'view_pdf',
      `Shows you the PDF file itself, so that you see its pages as a person does: the pictures, charts, tables and layout. Of ${MOST_SHOWN_MB} MB and ${MOST_SHOWN_PAGES} pages at most.`,
      {},
      [],
      (doc, _args, context) => {
        const { bytes, pages } = context?.prepared as Awaited<ReturnType<typeof showable>>;
        const name = doc.pdf.slice(doc.pdf.lastIndexOf('/') + 1);
        return { said: `"${name}", of ${pages} pages.`, file: { name, mediaType: 'application/pdf', bytes } };
      },
    ),
    prepares: (doc, _args, files) => showable(doc.pdf, files),
  },
  reading(
    'mark_passages',
    `Marks passages of the PDF, each by a quote of what it says, as one change. A quote is what one page says; a space, a line end or a hyphen at a line end makes no difference. extend marks the whole sentence or paragraph the quote starts in. One that is not found is refused alone, with its place in the list. ${MOST_IMPORTED} at most in one call. A marked passage is an item, which link_items links with items of other documents.`,
    {
      passages: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The passages to mark.',
        items: {
          type: 'object',
          properties: {
            quote: { type: 'string', minLength: 1, maxLength: 10_000, description: 'What it says, word for word.' },
            page: {
              type: 'integer',
              minimum: 1,
              description: 'The page it is on, counted from 1; the first page that says it where not given.',
            },
            extend: {
              type: 'string',
              enum: ['no', 'sentence', 'paragraph'],
              description: 'Whether the whole sentence or paragraph the quote starts in is marked; no where not given.',
            },
            name: {
              type: 'string',
              maxLength: 200,
              description: 'What it is called; its first words where not given.',
            },
          },
          required: ['quote'],
        },
      },
    },
    ['passages'],
    (before, args, context) => {
      const doc = copyOf(before);
      const said: string[] = [];
      const { taken, refused } = importEach(args, 'passages', entry => {
        const { id, page } = mark(doc, pagesOf(context), entry);
        said.push(`"${doc.passages.find(one => one.id === id)?.name}" (id ${id}, page ${page})`);
      });
      return {
        document: doc,
        said: [`Marked ${taken}: ${said.join(', ')}.`, refusedSaid(refused)].filter(Boolean).join(' '),
        label: taken === 1 ? 'Mark passage' : `Mark ${taken} passages`,
      };
    },
  ),
  agentFunction<Doc>(
    'rename_passage',
    'Gives a marked passage another name, here and in every document it is linked with.',
    { passage: PASSAGE, name: { type: 'string', minLength: 1, maxLength: 200, description: 'Its new name.' } },
    ['passage', 'name'],
    (before, args) => {
      const doc = copyOf(before);
      const passage = nth(doc.passages, passageNamed(doc, textArg(args, 'passage')));
      const was = passage.name;
      passage.name = textArg(args, 'name');
      return { document: doc, said: `"${was}" is called "${passage.name}".`, label: 'Rename passage' };
    },
  ),
  agentFunction<Doc>(
    'remove_passage',
    'Takes the mark of a passage away, and with it what it was linked with. The PDF file stays as it is.',
    { passage: PASSAGE },
    ['passage'],
    (before, args) => {
      const doc = copyOf(before);
      const { id, name } = nth(doc.passages, passageNamed(doc, textArg(args, 'passage')));
      removePassages(doc, [id]);
      return { document: doc, said: `"${name}" is no longer marked.`, label: 'Remove passage' };
    },
  ),
];

export const agent: AgentForm<Doc> = {
  name: 'pdf',
  about:
    'A PDF document shows a PDF file of the project and keeps the passages marked in it: sentences, paragraphs and other words, each with an id and a name. The PDF file itself is never changed. Read what the file says with read_pages or find_text, look at its pictures, charts and tables with view_pdf, mark what matters with mark_passages, and link a marked passage with items of other documents by link_items, so that a person goes from the item to the very sentence.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { pdf: '', passages: [] };
    if (!isPdfDocument(doc)) {
      throw new Error('A PDF document names a PDF file and holds the passages marked in it.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
