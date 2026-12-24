/* Asking a git (src/core/git/port.ts) a question by its name, as the tests that put the browser's git beside the git of a
   computer do: what it answered, or how it refused. */
import type { Git } from '../../src/core/git/port';
import { GitRefused, type GitRow } from '../../src/core/git/program/run';

export const ask = (git: Git, dir: string, name: GitRow, values: readonly unknown[]): Promise<unknown> =>
  (git[name] as (...given: unknown[]) => Promise<unknown>)(dir, ...values);

export interface Said {
  refused: boolean;
  code: number | null;
  /* what was answered, or the words of the refusal */
  answer: unknown;
}
/* What git said to something asked of it: its answer, or that it refused with its code and words. */
export async function said(asking: () => Promise<unknown>): Promise<Said> {
  try {
    return { refused: false, code: 0, answer: await asking() };
  } catch (error) {
    if (!(error instanceof GitRefused)) {
      throw error;
    }
    return { refused: true, code: error.code, answer: error.words };
  }
}
