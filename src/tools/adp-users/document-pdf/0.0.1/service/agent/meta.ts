/* What each function of the PDF document's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  set_pdf: {
    title: 'Set the PDF file shown',
    effect: { does: 'changes' },
    examples: [{ path: 'Safety manual.pdf' }, { path: '../contracts/Supply agreement.pdf' }],
  },
  read_pages: {
    title: 'Read the text of PDF pages',
    effect: { does: 'reads' },
    when: 'Use it before mark_passages, whose quotes are exactly what the pages say.',
    examples: [{ from: 1, to: 5 }],
  },
  find_text: {
    title: 'Find words in a PDF',
    effect: { does: 'reads' },
    when: 'Use it rather than read_pages where you know the words you look for.',
  },
  view_pdf: {
    title: 'Look at a PDF',
    effect: { does: 'reads' },
    when: 'Use it where a picture, a chart, a table or the layout matters, or where read_pages finds no text on a page; read_pages costs less for words.',
  },
  mark_passages: {
    title: 'Mark passages of a PDF',
    effect: { does: 'adds', repeatable: true },
    when: 'Use it to mark a sentence, a paragraph or other words of the PDF, so that link_items can link them with items of other documents.',
    examples: [
      {
        passages: [
          { quote: 'A workaround by hand is a loan, not a solution.', name: 'Manual workarounds' },
          { quote: 'Every batch passes the same checks', extend: 'paragraph', page: 2 },
        ],
      },
    ],
  },
  rename_passage: { title: 'Rename a marked passage', effect: { does: 'changes' } },
  remove_passage: {
    title: 'Remove a marked passage',
    effect: { does: 'removes' },
    when: 'Use it to take the mark away, with its links; the PDF file stays as it is.',
  },
};
