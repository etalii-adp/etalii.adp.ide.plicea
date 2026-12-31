/* docs/kinds.md lists the kinds of the catalogue, and says of each what the catalogue says. It is written from the
   catalogue, never by hand: WRITE_KINDS=1 node test/unit/run.mjs kinds writes it again. */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { adminCatalogue } from '../../src/core/service/catalogue/admin';
import {
  defaultAccepts as defaultAcceptsOf,
  kinds as kindsOf,
  words as wordsOf,
} from '../../src/core/service/catalogue/kinds';

const DEFAULT_ACCEPTS = defaultAcceptsOf();
const KINDS = kindsOf();
const WORDS = wordsOf();

/* the kinds of the administration portal, which its own catalogue has */
const ADMIN = adminCatalogue().kinds;

const FILE = 'docs/kinds.md';

/* the families, in the order the catalogue first names them, each with the name it has as a heading */
const HEADINGS: Record<string, string> = { ai: 'AI' };
const familyOf = (type: string): string => nth(type.slice('adp/'.length).split('-'), 0);
const headingOf = (family: string): string => HEADINGS[family] ?? nth(family, 0).toUpperCase() + family.slice(1);

const code = (text: string): string => '`' + text + '`';
/* a file of the File System view is the one kind that is neither a container nor kept by a rule of its own */
const isFile = (kind: (typeof KINDS)[number]): boolean => kind.name === 'structure-file';
/* how an element of a kind is kept, and what it opens in */
const keptAs = (kind: (typeof KINDS)[number]): string =>
  isFile(kind)
    ? 'Any file in the folder of an element'
    : kind.storedInside
      ? "Inside its parent's file"
      : kind.storedFiles?.length
        ? 'A folder with ' + kind.storedFiles.map(code).join(', ')
        : kind.storedSuffix
          ? 'One file, ' + code((/^[.@]/.test(kind.storedSuffix) ? '*' : '') + kind.storedSuffix)
          : kind.tool
            ? 'One file'
            : 'A folder';
const opensIn = (kind: (typeof KINDS)[number]): string =>
  kind.tool
    ? present(WORDS[kind.tool], 'WORDS[kind.tool]')
    : isFile(kind)
      ? present(WORDS.code, 'WORDS.code')
      : 'Canvas';
const labelOf = new Map(KINDS.map(kind => [present(kind.name, 'kind.name'), present(kind.label, 'kind.label')]));
/* the kinds whose tool, which is not the text editor, reads the files of a project on a person's computer */
const readsRealFiles = (): string[] =>
  KINDS.filter(kind => kind.files && kind.tool && kind.tool !== 'code').map(kind => present(kind.label, 'kind.label'));

function written(): string {
  const families = [...new Set(KINDS.map(kind => familyOf(present(kind.type, 'kind.type'))))];
  const lines = [
    '# Element tool types',
    '',
    'Every element of a solution is of one tool type, which the files and the code of Plicea name its `kind`. The `.adp` file of an element names its tool type by its type: a media type, `adp/` and then the family of the tool type and what it is, with a semantic version after an `@`.',
    '',
    'Kept as says how an element of the tool type is stored in the project, and Opens in what the document area shows it in. Takes names the tool types an element of the tool type can hold, where the tool type decides that; a container that names none takes what the element itself says, or else ' +
      DEFAULT_ACCEPTS.map(name => labelOf.get(name)).join(' and ') +
      '.',
    '',
    "In a real workspace, which is a project in a repository on a person's computer, an element opens in the tool of its tool type where that tool reads real files: " +
      readsRealFiles().join(', ') +
      '. An element of any other tool type that has a tool opens as its text there. Of a Scribbles document the tool draws the strokes; a drawing that holds an object of another type (a shape, a connection line, a text) is not drawn in part: it is a row in the Problems and opens as text ([project-format.md](project-format.md), section 13). A web page is shown by its tool and not changed: what changes it is its `page.html` and its `page.css` as text ([project-format.md](project-format.md), section 12.8). Its `page.html` is a press away: it is what the page shows as Text, in the row of views beside its designer. Of a page the tool shows what section 12.5 lists, each section in a tree of its own: a rule of `page.css` whose selector names two sections at once matches nothing, and of a rule for `:root`, `html` or `body` a section gets the custom properties and what text inherits.',
    '',
    `This file lists the ${KINDS.length} tool types of the catalogue (the \`tool.ts\` of each folder under \`src/tools/adp-users/\`), by family. It is written from the catalogue and a unit test holds it to it; after a change to the catalogue, \`WRITE_KINDS=1 node test/unit/run.mjs tool types\` writes it again.`,
  ];
  for (const family of families) {
    lines.push(
      '',
      `## ${headingOf(family)}`,
      '',
      '| Tool type | Type | Kept as | Opens in | Takes |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const kind of KINDS.filter(one => familyOf(present(one.type, 'one.type')) === family)) {
      lines.push(
        `| ${kind.label} | ${code(present(kind.type, 'kind.type'))} | ${keptAs(kind)} | ${opensIn(kind)} | ${(kind.takes ?? []).map(name => labelOf.get(name)).join(', ')} |`,
      );
    }
  }
  /* the kinds of the administration portal are a catalogue of their own (spec 101) */
  const adminLabel = new Map(ADMIN.map(kind => [kind.name, kind.label]));
  lines.push(
    '',
    '## The administration portal',
    '',
    `The administration portal has a catalogue of its own, of ${ADMIN.length} tool types (the \`tool.ts\` of each folder under \`src/tools/adp-admin/\`): what a data folder is made of ([project-format.md](project-format.md), section 14). No project of the user portal holds an element of these tool types, and a data folder holds no other.`,
    '',
    '| Tool type | Type | Kept as | Takes |',
    '| --- | --- | --- | --- |',
  );
  for (const kind of ADMIN) {
    lines.push(
      `| ${kind.label} | ${code(kind.type)} | ${kind.storedSuffix ? 'One file, ' + code('*' + kind.storedSuffix) : 'A folder'} | ${kind.takes.map(name => adminLabel.get(name)).join(', ')} |`,
    );
  }
  return lines.join('\n') + '\n';
}

test('docs/kinds.md lists every kind of the catalogue as the catalogue has it', () => {
  if (process.env.WRITE_KINDS) {
    writeFileSync(FILE, written());
  }
  assert.equal(
    readFileSync(FILE, 'utf8'),
    written(),
    'docs/kinds.md is not what the catalogue says: write it again with WRITE_KINDS=1 node test/unit/run.mjs kinds',
  );
});
