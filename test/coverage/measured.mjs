/* What ran, told in lines of the sources. V8 says which ranges of a script ran; a script the tests run is mostly a
   bundle, whose map says which line of which source each piece of it was made from. A line ran where a piece of it
   did, in any script of any test. */
import { transformSync } from 'esbuild';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve('.');
const PAGES = 'dist/pages';
const PACKAGES = `${PAGES}/tools/packages`;

/* the address the service side of a tool's package is measured by (esbuild.mjs), and the file it is */
const PACKAGE = 'file:///plicea-package/';
export const packageAddress = (tool, file) => `${PACKAGE}${tool}/${file}`;
let packages;
const packageFile = (tool, file) => {
  packages ??= existsSync(PACKAGES) ? readdirSync(PACKAGES) : [];
  const folder = packages.find(one => one === tool || one.startsWith(`${tool}@`));
  return folder && `${PACKAGES}/${folder}/${file}`;
};
/* the file of this repository a script was loaded from, from its root; undefined for what is none */
function fileAt(url) {
  if (url.startsWith(PACKAGE)) {
    return packageFile(...url.slice(PACKAGE.length).split('/'));
  }
  if (url.startsWith('file:')) {
    const file = relative(ROOT, fileURLToPath(url)).split(sep).join('/');
    return file.startsWith('../') ? undefined : file;
  }
  return /^https?:/.test(url) ? PAGES + decodeURIComponent(new URL(url).pathname) : undefined;
}

/* the sources that are measured: what Plicea is made of, and neither its tests nor what the build writes */
const MEASURED = ['src', 'scripts'];
const ENDINGS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs']);
const LEFT_OUT = /(^|\/)(node_modules|dist|out|tests|gen)\/|\.d\.[cm]?ts$|\.test\.tsx?$/;
export const sources = () =>
  MEASURED.flatMap(folder =>
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter(one => one.isFile() && ENDINGS.has(extname(one.name)))
      .map(one => `${one.parentPath}/${one.name}`.split(sep).join('/')),
  ).filter(file => !LEFT_OUT.test(file));

/* the pieces of a map as numbers, four a piece: the line and column in the script, and the source and its line */
const DIGITS = new Map(
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].map((one, at) => [one.charCodeAt(0), at]),
);
const SEMICOLON = 59;
const COMMA = 44;
function piecesOf(mappings) {
  const pieces = [];
  let line = 0;
  let column = 0;
  let source = 0;
  let sourceLine = 0;
  let field = 0;
  let value = 0;
  let shift = 0;
  for (let at = 0; at <= mappings.length; at++) {
    const code = at < mappings.length ? mappings.charCodeAt(at) : SEMICOLON;
    if (code === COMMA || code === SEMICOLON) {
      if (field >= 4) {
        pieces.push(line, column, source, sourceLine);
      }
      field = 0;
      if (code === SEMICOLON) {
        line++;
        column = 0;
      }
      continue;
    }
    const digit = DIGITS.get(code);
    value += (digit & 31) << shift;
    if (digit & 32) {
      shift += 5;
      continue;
    }
    const by = value & 1 ? -(value >> 1) : value >> 1;
    if (field === 0) {
      column += by;
    } else if (field === 1) {
      source += by;
    } else if (field === 2) {
      sourceLine += by;
    }
    field++;
    value = shift = 0;
  }
  return pieces;
}

/* What closes something runs nothing of its own, and an import and a list of exports are gone from a bundle. */
const CLOSES = /[)\]};,]/;
const NAMES_ONLY = /^(import\b(?!\s*[(.])|export\s*[{*])/;
/* the pieces of a script that run something, in its order: where each starts, and its source and line there */
function mapped(code, map) {
  const starts = [0];
  for (let at = code.indexOf('\n'); at >= 0; at = code.indexOf('\n', at + 1)) {
    starts.push(at + 1);
  }
  const pieces = piecesOf(map.mappings);
  const at = [];
  const source = [];
  const line = [];
  let names = false;
  for (let one = 0; one < pieces.length; one += 4) {
    const start = starts[pieces[one]];
    if (one === 0 || pieces[one] !== pieces[one - 4]) {
      names = NAMES_ONLY.test(code.slice(start, start + 16));
    }
    /* esbuild says where a statement starts before it writes the spaces in front of it */
    let offset = start + pieces[one + 1];
    while (code[offset] === ' ') {
      offset++;
    }
    if (names || offset >= code.length || CLOSES.test(code[offset])) {
      continue;
    }
    at.push(offset);
    source.push(pieces[one + 2]);
    line.push(pieces[one + 3] + 1);
  }
  return { at, source, line, sources: map.sources, length: code.length };
}

const LOADERS = { '.ts': 'ts', '.tsx': 'tsx' };
/* the lines of a source that run something, in its order */
export function linesOf(file, text = readFileSync(file, 'utf8')) {
  const loader = LOADERS[extname(file)] ?? 'js';
  const { code, map } = transformSync(text, { loader, jsx: 'automatic', sourcemap: 'external' });
  return [...new Set(mapped(code, JSON.parse(map)).line)].sort((a, b) => a - b);
}

/* a source that runs as it is written: each of its lines, where its first character is */
function asWritten(file) {
  const text = readFileSync(file, 'utf8');
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) {
    starts.push(at + 1);
  }
  const line = linesOf(file, text);
  return {
    at: line.map(one => starts[one - 1] + text.slice(starts[one - 1]).search(/\S/)),
    source: line.map(() => 0),
    line,
    sources: [file],
    length: text.length,
  };
}

/* the scripts that many tests run, read once for a command: the pages, the packages and the program, which a command
   may build again */
const kept = new Map();
export const forget = () => {
  kept.clear();
};
function scriptAt(file) {
  if (kept.has(file)) {
    return kept.get(file);
  }
  let script;
  if (existsSync(file)) {
    /* the code of a package for the pages was named by the build after esbuild wrote it (scripts/tool-package.mjs) */
    const map = [`${file}.map`, join(dirname(file), 'stdin.js.map')].find(
      (one, at) => existsSync(one) && (at === 0 || basename(file) === 'client.js'),
    );
    if (map) {
      script = mapped(readFileSync(file, 'utf8'), JSON.parse(readFileSync(map, 'utf8')));
    } else if (MEASURED.includes(file.split('/')[0])) {
      script = asWritten(file);
    }
  }
  if (!file.startsWith('test/')) {
    kept.set(file, script);
  }
  return script;
}

/* The program runs the code of a package as the body of a function: the head Node gives it, and the line the program
   puts first (moduleOf of src/service/adp-workspace.ts), stand before what the file holds. The online version's worker
   loads the same file as a module, with nothing before it. */
const FUNCTION_HEAD = '(async function anonymous(\n) {\n"use strict";\n'.length;
/* Adds to ran, by source and line, the most a line ran in one script, as one file of V8 says it (NODE_V8_COVERAGE,
   browser.mjs). */
export function addRan(ran, { result }) {
  for (const { url, functions } of result) {
    const file = fileAt(url);
    const script = file && scriptAt(file);
    if (!script) {
      continue;
    }
    const ends = Math.max(...functions.map(one => one.ranges[0].endOffset));
    const offset = url.startsWith(PACKAGE) && ends > script.length ? FUNCTION_HEAD : 0;
    /* the ranges from the outer to the inner, the last of which that holds a piece says how often it ran */
    const ranges = functions
      .flatMap(one => one.ranges)
      .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
    const open = [];
    let next = 0;
    for (let one = 0; one < script.at.length; one++) {
      const at = script.at[one] + offset;
      while (next < ranges.length && ranges[next].startOffset <= at) {
        while (open.length && open[open.length - 1].endOffset <= ranges[next].startOffset) {
          open.pop();
        }
        open.push(ranges[next++]);
      }
      while (open.length && open[open.length - 1].endOffset <= at) {
        open.pop();
      }
      const count = open[open.length - 1]?.count ?? 0;
      if (!count) {
        continue;
      }
      const source = script.sources[script.source[one]].replace(/^(\.\.\/)+/, '');
      const lines = ran.get(source) ?? ran.set(source, new Map()).get(source);
      lines.set(script.line[one], Math.max(lines.get(script.line[one]) ?? 0, count));
    }
  }
}
