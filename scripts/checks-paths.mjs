/* The files that the documentation and the comments name are there: a path that is written out leads a reader, a person
   or an agent, to what is meant, and says something untrue once the file has moved (Peter, 2026-12-28). What is made and
   not kept, as the output of the build and of a test, and what is another repository's, as etalii.adp's docs/, is
   no path of this one. */
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { runProgram } from './programs.mjs';

const READ = /\.(?:md|tsx?|mjs|css|proto|ya?ml)$/;
/* what is not ours to change, what is made, and what is about files that are nowhere on purpose */
const LEFT = /^examples\/|\/(?:gen|fixtures|templates|schemes|reference)\/|PROVENANCE|LICENSE|^test\/unit\/checks/;
const COMMENT = /\/\*[^]*?\*\/|(?<![:\w])\/\/[^\n]*|^\s*# [^\n]*/gm;
/* a path from the root of the repository, in one of the folders whose names are nobody else's */
const NAMED =
  /(?<![\w./@>-])(?:src\/(?:core|service|desktop|container|relay|tools)|docs|scripts|test\/(?:unit|e2e|support|merge|tools)|\.github)\/[\w.@/<>*{}$…-]*/g;
const MADE = /^src\/core\/(?:service\/example|storage)\/gen(?:\/|$)|^docs\/open-source(?:\/|$)/;
const ELSEWHERE = /etalii\.adp(?:\.\w+)*'s $/;

/** The paths of a text that lead nowhere, given what is there: every file, and every folder a file is in. */
export function goneIn(file, text, there) {
  const said = file.endsWith('.md') ? [{ 0: text, index: 0 }] : [...text.matchAll(COMMENT)];
  return said.flatMap(part =>
    [...part[0].matchAll(NAMED)].flatMap(found => {
      const path = found[0].replace(/[./]+$/, '');
      const before = part[0]
        .slice(Math.max(0, found.index - 40), found.index)
        .replace(/\s*\n\s*/g, ' ')
        .replace(/`$/, '');
      const known =
        /[<>*{}$…]/.test(found[0]) ||
        MADE.test(path) ||
        /* a tool speaks of its own docs/ */
        (path.startsWith('docs/') && (file.startsWith('src/tools/') || path === 'docs/readme.md')) ||
        ELSEWHERE.test(before) ||
        ['', '.ts', '.tsx', '.mjs'].some(ending => there.has(path + ending));
      const line = text.slice(0, (part.index ?? 0) + found.index).split('\n').length;
      return known ? [] : [`${file}:${line}: names ${path}, which is not there; say where it is now (docs/tools.md)`];
    }),
  );
}

/** What a repository of these files has at a path: the files, and the folders they are in. */
export function placesOf(files) {
  const there = new Set(files);
  for (const file of files) {
    for (let folder = posix.dirname(file); folder !== '.' && !there.has(folder); folder = posix.dirname(folder)) {
      there.add(folder);
    }
  }
  return there;
}

/** The paths that lead nowhere in every document and comment of the repository. */
export function gonePaths() {
  /* a copy without its .git, as a download of the sources, was looked through before it was made */
  const { status, stdout } = runProgram('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  if (status !== 0) {
    return [];
  }
  const files = stdout.split('\n').filter(Boolean);
  const there = placesOf(files);
  return files
    .filter(file => READ.test(file) && !LEFT.test(file))
    .flatMap(file => {
      try {
        return goneIn(file, readFileSync(file, 'utf8'), there);
      } catch {
        /* a file that is taken away and not committed yet */
        return [];
      }
    });
}
