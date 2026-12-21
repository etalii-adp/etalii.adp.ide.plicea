/* What is wrong in a prompt queue's .prompts.md, as its designer reads it (client/queue.ts, etalii.adp spec 111): the
   envelope on line 1 that says what the file is, a title, and the list of prompts under `## Prompts`. None of it keeps
   the designer from showing the file; a line of the list that is no prompt is a note of its own, and no fault. */
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { said } from '../../../../../../core/platform/service/checking';
import { readQueue } from '../../client/queue';
import { ENVELOPE } from '../../disk/starter';

/* the envelope, of whichever version of the file's form */
const MARK = /^<!--\s*ded:\s*[\d.]+\s+designer:\s*etalii\/prompt-queue\s*-->/;

export const checks: DocumentChecks = ({ text }) => {
  const found: string[] = [];
  const queue = readQueue(text);
  if (!MARK.test(queue.lines[0] ?? '')) {
    found.push(`line 1 does not say what the file is: ${ENVELOPE}`);
  }
  if (queue.titleAt < 0) {
    found.push('it has no title: a heading of level 1, as # Prompts for the release');
  }
  if (queue.listAt < 0) {
    found.push('it has no list of prompts: a line ## Prompts, with the prompts under it');
  }
  return said(found);
};
