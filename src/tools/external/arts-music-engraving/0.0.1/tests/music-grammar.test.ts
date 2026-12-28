/* The grammar of LilyPond's language (etalii.adp spec 120, part B): the modes of format/lexer.ts, music, lyrics,
   figures and markup, where a markup ends, values of Scheme as one token, and how format/grammar.ts nests the signs.
   Where LilyPond's own regression inputs have been fetched (tests/reference/fetch-regression.mjs, into a folder git
   leaves out, as they are GPL), every one of them is read too. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Tree } from '@etalii/lark';
import { lexLily } from '../format/reading/lex-lily';
import { parseLily } from '../format/reading/grammar';
import { present } from '../../../../../core/platform/present';

const kinds = (text: string) => lexLily(text).map(token => `${token.type}:${token.value}`);
const of = (text: string, type: string) =>
  lexLily(text)
    .filter(token => token.type === type)
    .map(token => token.value);

test('notes, chords, durations and what follows a note are signs of music', () => {
  assert.deepEqual(kinds("c'4.~ <c e g>2-> r8\\f"), [
    'WORD:c',
    "SIGN:'",
    'NUMBER:4',
    'SIGN:.',
    'SIGN:~',
    'LCHORD:<',
    'WORD:c',
    'WORD:e',
    'WORD:g',
    'RCHORD:>',
    'NUMBER:2',
    'ARTIC:->',
    'WORD:r',
    'NUMBER:8',
    'COMMAND:\\f',
  ]);
  assert.deepEqual(kinds('<< { a } \\\\ { b } >> \\< \\!'), [
    'LSIM:<<',
    'LBRACE:{',
    'WORD:a',
    'RBRACE:}',
    'VOICESEP:\\\\',
    'LBRACE:{',
    'WORD:b',
    'RBRACE:}',
    'RSIM:>>',
    'CMDSYM:\\<',
    'CMDSYM:\\!',
  ]);
  assert.deepEqual(of('\\override Staff.TimeSignature.stencil = ##f', 'SCHEME'), ['##f']);
  assert.deepEqual(of('c-1 d^"dolce" e_\\markup x', 'DIR'), ['-', '^', '_']);
});

test('lyrics follow \\lyricmode, \\addlyrics and \\lyricsto, and music comes back after them', () => {
  const text = '\\relative { c4 d } \\addlyrics { Twin4 -- kle, __ twin _ } { e f }';
  assert.deepEqual(of(text, 'LYRIC'), ['Twin', '--', 'kle,', '__', 'twin', '_']);
  assert.deepEqual(of(text, 'WORD'), ['c', 'd', 'e', 'f']);
  assert.deepEqual(of('\\new Lyrics \\lyricsto "melody" { Wie ei -- ne }', 'LYRIC'), ['Wie', 'ei', '--', 'ne']);
  assert.deepEqual(of('\\new Lyrics \\lyricsto melody { Wie }', 'LYRIC'), ['Wie']);
  assert.deepEqual(of('\\lyricmode { \\set stanza = "1." Hel4. lo }', 'SIGN'), ['=', '.']);
  /* a name held by a command ends what \addlyrics waits for */
  assert.deepEqual(of('\\addlyrics \\verseOne { c d }', 'WORD'), ['c', 'd']);
});

test('figures are not notes with articulations', () => {
  assert.deepEqual(kinds('\\figures { <_+> <6 4> }').slice(2, 6), ['LCHORD:<', 'DIR:_', 'SIGN:+', 'RCHORD:>']);
});

test('a markup ends where its commands have their arguments', () => {
  const ends = (text: string) => {
    const tokens = lexLily(text);
    const end = present(
      tokens.find(token => token.type === 'MEND'),
      "tokens.find(token => token.type === 'MEND')",
    );
    return text.slice(0, end.startPos);
  };
  assert.equal(ends('c^\\markup \\bold foo d4'), 'c^\\markup \\bold foo');
  assert.equal(ends('\\markup \\fontsize #2 { a, b } c'), '\\markup \\fontsize #2 { a, b }');
  assert.equal(
    ends("\\markup \\override #'(baseline-skip . 2) \\column { \\line { A } B } c"),
    "\\markup \\override #'(baseline-skip . 2) \\column { \\line { A } B }",
  );
  assert.equal(ends('\\markup "x" c'), '\\markup "x"');
  assert.equal(ends('\\markup \\title c'), '\\markup \\title');
  assert.equal(ends("\\markup \\score { c'4 { d } \\layout { } } e"), "\\markup \\score { c'4 { d } \\layout { } }");
  assert.deepEqual(of('\\markup { Hello, world! }', 'MWORD'), ['Hello,', 'world!']);
  assert.deepEqual(of("\\markup \\score { c'4 }", 'WORD'), ['c']);
});

test('a value of Scheme is one token, with its lists, strings, characters and music inside', () => {
  assert.deepEqual(of('#(define (f x) (if (> x 1) "a)" #\\( )) c', 'SCHEME'), [
    '#(define (f x) (if (> x 1) "a)" #\\( ))',
  ]);
  assert.deepEqual(of('x = #(define-music-function (m) (ly:music?) #{ \\relative { c4 #m } #}) d', 'SCHEME'), [
    '#(define-music-function (m) (ly:music?) #{ \\relative { c4 #m } #})',
  ]);
  assert.deepEqual(of("#'((1 . 2) (3 . 4)) $@(list 1) #UP #-1.5", 'SCHEME'), [
    "#'((1 . 2) (3 . 4))",
    '$@(list 1)',
    '#UP',
    '#-1.5',
  ]);
});

test('spaces and comments are no tokens, and every token has its place', () => {
  const text = '% a comment\n%{ a block\n of comment %}\n  c4 "two\nlines" d';
  const tokens = lexLily(text);
  assert.deepEqual(
    tokens.map(token => token.value),
    ['c', '4', '"two\nlines"', 'd'],
  );
  for (const token of tokens) {
    assert.equal(text.slice(token.startPos, token.endPos), token.value);
  }
  assert.deepEqual(
    [
      present(tokens[0], 'tokens[0]').line,
      present(tokens[0], 'tokens[0]').column,
      present(tokens[3], 'tokens[3]').line,
    ],
    [4, 3, 5],
  );
});

test('the grammar nests the groups, and says where a text is not whole', () => {
  const tree = parseLily('\\score { << \\new Staff { <c e>4 } >> \\layout { } } \\markup \\bold x');
  assert.deepEqual(
    tree.children.map(child => (child && 'data' in child ? child.data : child?.type)),
    ['COMMAND', 'brace', 'markup'],
  );
  const brace = tree.children[1] as Tree;
  assert.equal((brace.children[1] as Tree).data, 'simultaneous');
  assert.throws(() => parseLily('{ c d'), /line 1, column 6|\$END/);
  assert.throws(() => parseLily('{ c } }'), /line 1, column 7/);
  assert.throws(() => parseLily('c ; d'), /line 1, column 3/);
});

/* LilyPond's own inputs, where they were fetched */
const REGRESSION =
  process.env.LILYPOND_REGRESSION ?? 'src/tools/external/arts-music-engraving/0.0.1/tests/reference/regression';
test('every regression input of LilyPond is read', { skip: !existsSync(REGRESSION) && 'not fetched' }, () => {
  const files: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else if (/\.i?ly$/.test(name)) {
        files.push(path);
      }
    }
  };
  walk(REGRESSION);
  const failed = files.filter(file => {
    try {
      parseLily(readFileSync(file, 'utf8'));
      return false;
    } catch {
      return true;
    }
  });
  assert.deepEqual(failed, []);
  assert.ok(files.length > 2000);
});
