/* What a new mind map starts with: a small document that shows what the tool is for, which a person makes their
   own. */
import type { MindMapDocument } from './tools-document';

export const starter = (name: string): MindMapDocument => ({
  root: {
    text: name,
    children: [
      { text: 'Why', children: [{ text: 'The need' }, { text: 'Who it is for' }] },
      { text: 'What', children: [{ text: 'In scope' }, { text: 'Out of scope' }] },
      { text: 'How', children: [{ text: 'First step' }, { text: 'Risks' }] },
      { text: 'Open questions' },
    ],
  },
});
