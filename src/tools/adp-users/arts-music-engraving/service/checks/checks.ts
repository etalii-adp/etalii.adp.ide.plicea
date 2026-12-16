/* What is wrong in a file of LilyPond (etalii.adp spec 120, FR-013, FR-014, contracts/language.md), checked on the
   service whenever the file, or a file it includes, is another: where it stops being a whole text of LilyPond, as an
   error at its place, and each \include of a file that is not there, or is outside the project, as a warning on the
   line that includes it. */
import type { Finding, FindingChecks } from '../../../../../core/platform/service/statement';
import { lexLily } from '../../format/lexer';
import { readLily, unquote } from '../../format/syntax';

export const checks: FindingChecks = async file => {
  const read = readLily(file.text);
  if (read.fault) return [{ severity: 'error', ...read.fault }];
  const found: Finding[] = [];
  const tokens = lexLily(file.text);
  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'COMMAND' || token.value !== '\\include') continue;
    const named = tokens[index + 1];
    if (named?.type !== 'STRING') continue;
    const path = unquote(named.value);
    if (!file.beside) continue;
    /* a file LilyPond holds itself, as english.ly or gregorian.ly, is found by its name alone */
    if (!path.includes('/') && SYSTEM_FILES.has(path)) continue;
    if ((await file.beside(path)) === undefined)
      found.push({
        severity: 'warning',
        message: `The file "${path}" this includes is not beside it in the project, so what it holds is not drawn.`,
        line: token.line ?? 1,
        column: token.column ?? 1,
      });
  }
  return found;
};

/* the files LilyPond 2.26 brings, which a score includes by their names (ly/ of its installation) */
const SYSTEM_FILES = new Set(
  [
    'arabic',
    'articulate',
    'bagpipe',
    'base-tkit',
    'catalan',
    'deutsch',
    'english',
    'espanol',
    'event-listener',
    'festival',
    'gregorian',
    'hel-arabic',
    'italiano',
    'makam',
    'nederlands',
    'norsk',
    'persian',
    'portugues',
    'predefined-guitar-fretboards',
    'predefined-guitar-ninth-fretboards',
    'predefined-mandolin-fretboards',
    'predefined-ukulele-fretboards',
    'suomi',
    'svenska',
    'turkish-makam',
    'vlaams',
    'lilypond-book-preamble',
    'graphviz-init',
    'scale-definitions-init',
    'string-tunings-init',
    'toc-init',
    'satb',
    'ssaattbb',
    'piano-tkit',
    'vocal-tkit',
    'staff-tkit',
    'lyrics-tkit',
    'titling-init',
    'paper-defaults-init',
  ].map(name => `${name}.ly`),
);
