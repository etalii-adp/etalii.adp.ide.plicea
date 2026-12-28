/* A text of LilyPond read by the grammar (grammar.ts), or what makes it no whole text, said in words for the person who
   wrote it and at its place: a group that is never closed (at where it opens), a closing sign that closes no group or
   another one than is open, a character that is no sign of LilyPond. */
import type { Token, Tree } from '@etalii/lark';
import { parseLily } from './grammar';
import { lexLily } from './lex-lily';
import { present } from '../../../../../../core/platform/present';

export interface Fault {
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
export type ReadLily =
  { readonly tree: Tree; readonly fault?: undefined } | { readonly tree?: undefined; readonly fault: Fault };

const OPENS: Record<string, string> = { LBRACE: 'RBRACE', LSIM: 'RSIM', LCHORD: 'RCHORD' };
const SIGN: Record<string, string> = { LBRACE: '{', RBRACE: '}', LSIM: '<<', RSIM: '>>', LCHORD: '<', RCHORD: '>' };

const at = (token: Token) => ({ line: token.line ?? 1, column: token.column ?? 1 });

/* the fault of a text the grammar refused, from its tokens: the groups open where it went wrong */
function faultOf(text: string, error: unknown): Fault {
  const tokens = lexLily(text);
  const open: Token[] = [];
  for (const token of tokens) {
    if (OPENS[token.type]) {
      open.push(token);
      continue;
    }
    if (token.type === 'BAD') {
      return { message: `"${token.value}" is no sign of LilyPond.`, ...at(token) };
    }
    const closes = Object.entries(OPENS).find(([, closer]) => closer === token.type)?.[0];
    if (!closes) {
      continue;
    }
    const top = open.at(-1);
    if (!top) {
      return { message: `This ${SIGN[token.type]} closes no group: none is open here.`, ...at(token) };
    }
    if (top.type !== closes) {
      return {
        message: `This ${SIGN[token.type]} closes no ${SIGN[closes]}: the ${SIGN[top.type]} of line ${top.line}, column ${top.column} is still open, and needs a ${SIGN[present(OPENS[top.type], 'OPENS[top.type]')]} first.`,
        ...at(token),
      };
    }
    open.pop();
  }
  const top = open.at(-1);
  if (top) {
    return {
      message: `This ${SIGN[top.type]} is never closed: the text ends before its ${SIGN[present(OPENS[top.type], 'OPENS[top.type]')]}.`,
      ...at(top),
    };
  }
  const where = error as { line?: number; column?: number };
  return {
    message: `The text is no whole text of LilyPond here.`,
    line: Math.max(1, where.line ?? 1),
    column: Math.max(1, where.column ?? 1),
  };
}

/* the texts read last and what they read as: a score that includes the same files again, and the checks and drawing
   of several scores that include them, read each once; what is read is never changed by its readers */
const READ_LAST = 256;
const readLast = new Map<string, ReadLily>();

/* A LilyPond text read, or where it is not whole, kept for a while. */
export function readLily(text: string): ReadLily {
  const kept = readLast.get(text);
  if (kept) {
    readLast.delete(text);
    readLast.set(text, kept);
    return kept;
  }
  let read: ReadLily;
  try {
    read = { tree: parseLily(text) };
  } catch (error) {
    read = { fault: faultOf(text, error) };
  }
  readLast.set(text, read);
  if (readLast.size > READ_LAST) {
    readLast.delete(present(readLast.keys().next().value, 'readLast.keys().next().value'));
  }
  return read;
}

/* what a string of LilyPond says, without its quotes and with its escapes read */
export const unquote = (value: string): string =>
  value
    .slice(1, value.endsWith('"') && value.length > 1 ? -1 : undefined)
    .replace(/\\(.)/gs, (_, char: string) => ({ n: '\n', t: '\t' })[char] ?? char);
