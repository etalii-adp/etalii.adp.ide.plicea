/* What is wrong in a file of LilyPond (etalii.adp spec 120, FR-013, FR-014, FR-052, contracts/language.md), checked on
   the service whenever the file, or a file it includes, is another: where it stops being a whole text of LilyPond, as an
   error at its place; and otherwise every problem the reader and the placing of the music find, read with the files it
   includes as the designer reads them: a command or a note name that is not known, a variable that is used and never
   defined, an \include of a file that is not there or that leads back to itself, a bar that does not add up, a
   construct that is kept but not drawn, and a \version that LilyPond does not know. Each is said on the line it is
   written in. What is wrong in a file this one includes is said on that file's own item. */
import type { Finding, FindingChecks } from '../../../../_service/statement';
import { placeScore } from '../../model/place';
import { readScore } from '../../format/read';
import { readLily } from '../../format/syntax';

/* how many times the files asked for are fetched and the score read again, at most */
const MOST_ROUNDS = 24;

export const checks: FindingChecks = async file => {
  const read = readLily(file.text);
  if (read.fault) return [{ severity: 'error', ...read.fault }];
  /* the reader asks for the files it includes as it meets them, so the score is read again with each file it asked for
     that was not yet fetched, until it asks for none */
  const files = new Map<string, string | undefined>();
  let score = placeScore(readScore(file.text, path => files.get(path)));
  for (let round = 0; round < MOST_ROUNDS && file.beside; round++) {
    const asked: string[] = [];
    readScore(file.text, path => {
      if (!files.has(path)) asked.push(path);
      return files.get(path);
    });
    if (!asked.length) break;
    for (const path of new Set(asked)) files.set(path, await file.beside(path));
    score = placeScore(readScore(file.text, path => files.get(path)));
  }
  const found: Finding[] = [];
  const said = new Set<string>();
  /* a file that holds no \score or \book, or that is named .ily, is a part a score includes, whose names the
     including score defines */
  const fragment = !/\\(score|book|bookpart)\b/.test(file.text) || !!file.name?.endsWith('.ily');
  for (const problem of score.problems) {
    if (problem.from.file !== '') continue;
    if (fragment && / is not known: /.test(problem.message)) continue;
    const key = `${problem.from.line}:${problem.from.column}:${problem.message}`;
    if (said.has(key)) continue;
    said.add(key);
    found.push({
      severity: problem.severity,
      message: problem.message,
      line: problem.from.line,
      column: problem.from.column,
    });
  }
  return found;
};
