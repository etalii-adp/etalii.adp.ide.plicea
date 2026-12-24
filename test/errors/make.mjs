/* A project with one of each error a project's files can have (FR-026, SC-009), each in a level of its own so that what
   one disables is told apart from the rest, and how each is repaired. As a program it writes the project into a
   folder: node test/errors/make.mjs <folder>. */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

const MD = 'kind: adp/document-markdown@0.0.1';
const adp = (id, name, kind, children = []) =>
  [
    `id: ${id}`,
    `name: "${name}"`,
    `kind: adp/${kind}@0.0.1`,
    ...(children.length ? ['children:', ...children.map(line => `  - { ${line} }`)] : []),
    '',
  ].join('\n');
const level = (id, name, children) => adp(id, name, 'structure-group', children);
const CONFLICT = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> theirs\n';
const PICTURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0xff]);

/* Each error: the level it is in, the files that make it, the files it touches (which are disabled, and no other),
   the rows of the Explorer those are (by their names from the level down), the words its row of the Problems starts
   with or holds, whether it is repaired in a file's text, which the row then opens, and the files that repair it
   (null: the file is deleted). */
export const FAULTS = [
  {
    code: 'duplicate-id',
    level: 'Twice',
    /* in two levels: an id that one .adp enters twice is that file's own error */
    files: {
      'twice/.adp': level('twic0000', 'Twice', [
        `id: same0000, file: one.md, name: "One", ${MD}`,
        'id: more0000, folder: more',
      ]),
      'twice/one.md': '# One\n',
      'twice/more/.adp': level('more0000', 'More', [`id: same0000, file: two.md, name: "Two", ${MD}`]),
      'twice/more/two.md': '# Two\n',
    },
    touches: ['twice/.adp', 'twice/more/.adp', 'twice/more/two.md', 'twice/one.md'],
    rows: ['Twice', 'Twice › One', 'Twice › More', 'Twice › More › Two'],
    asText: true,
    says: '"One" and "Two" carry the same id',
    repair: {
      'twice/more/.adp': level('more0000', 'More', [`id: othr0000, file: two.md, name: "Two", ${MD}`]),
    },
  },
  {
    code: 'id-mismatch',
    level: 'Mismatch',
    files: {
      'mismatch/.adp': level('mism0000', 'Mismatch', ['id: part0001, folder: part']),
      'mismatch/part/.adp': level('part0002', 'Part of mismatch'),
    },
    touches: ['mismatch/.adp', 'mismatch/part/.adp'],
    rows: ['Mismatch', 'Mismatch › Part of mismatch'],
    asText: true,
    says: 'mismatch/.adp enters mismatch/part with the id part0001',
    repair: { 'mismatch/part/.adp': level('part0001', 'Part of mismatch') },
  },
  {
    code: 'gone',
    level: 'Gone',
    files: {
      'gone/.adp': level('gone0000', 'Gone', [
        `id: left0000, file: left.md, name: "Left", ${MD}`,
        `id: here0000, file: here.md, name: "Here", ${MD}`,
      ]),
      'gone/here.md': '# Here\n',
    },
    touches: ['gone/.adp'],
    rows: ['Gone'],
    asText: true,
    says: '"Left" is entered in gone/.adp and its file, gone/left.md, is not there.',
    repair: { 'gone/left.md': '# Left\n' },
  },
  {
    code: 'unreadable-settings',
    level: 'Settings',
    files: {
      'settings/.adp': level('sett0000', 'Settings', ['id: part0003, folder: part']),
      'settings/part/.adp': 'id: [\n',
    },
    touches: ['settings/part/.adp'],
    rows: ['Settings › part'],
    asText: true,
    says: 'settings/part/.adp cannot be read.',
    repair: { 'settings/part/.adp': level('part0003', 'Part of settings') },
  },
  {
    code: 'unknown-kind',
    level: 'Kind',
    files: {
      'kind/.adp': level('kind0000', 'Kind', ['id: part0004, folder: part']),
      'kind/part/.adp': adp('part0004', 'Part of kind', 'structure-nothing'),
    },
    touches: ['kind/part'],
    rows: ['Kind › Part of kind'],
    asText: false,
    says: 'No tool here knows the kind adp/structure-nothing.',
    repair: { 'kind/part/.adp': level('part0004', 'Part of kind') },
  },
  {
    code: 'conflict',
    level: 'Conflict',
    files: {
      'conflict/.adp': level('conf0000', 'Conflict', [`id: merg0000, file: merged.md, name: "Merged", ${MD}`]),
      'conflict/merged.md': '# Merged\n' + CONFLICT,
    },
    touches: ['conflict/merged.md'],
    rows: ['Conflict › Merged'],
    asText: true,
    says: 'conflict/merged.md holds a conflict that is not resolved.',
    repair: { 'conflict/merged.md': '# Merged\nours and theirs\n' },
  },
  {
    code: 'conflict',
    level: 'Conflict in settings',
    files: {
      'both/.adp': level('both0000', 'Conflict in settings', ['id: part0005, folder: part']),
      'both/part/.adp': 'id: part0005\n' + CONFLICT + 'kind: adp/structure-group@0.0.1\n',
    },
    touches: ['both/part/.adp'],
    rows: ['Conflict in settings › part'],
    asText: true,
    says: 'both/part/.adp holds a conflict that is not resolved.',
    repair: { 'both/part/.adp': level('part0005', 'Part of both') },
  },
  {
    code: 'unreadable-document',
    level: 'Document',
    files: {
      'document/.adp': level('docu0000', 'Document', [`id: pict0000, file: picture.md, name: "Picture", ${MD}`]),
      'document/picture.md': PICTURE,
    },
    touches: ['document/picture.md'],
    rows: ['Document › Picture'],
    asText: false,
    says: 'document/picture.md cannot be read.',
    repair: { 'document/picture.md': '# A picture, in words\n' },
  },
  /* a name Windows keeps for itself cannot be made on Windows to begin with */
  ...(process.platform === 'win32'
    ? []
    : [
        {
          code: 'name',
          level: 'Name',
          files: {
            'name/.adp': level('name0000', 'Name', [`id: auxf0000, file: aux.md, name: "Aux", ${MD}`]),
            'name/aux.md': '# Aux\n',
          },
          touches: ['name/aux.md'],
          rows: ['Name › Aux'],
          asText: false,
          says: '"aux.md" is a name Windows keeps for itself.',
          repair: {
            'name/.adp': level('name0000', 'Name', [`id: auxf0000, file: other.md, name: "Aux", ${MD}`]),
            'name/aux.md': null,
            'name/other.md': '# Aux\n',
          },
        },
      ]),
];

/* the folder of each level, by the first of its files */
const folderOf = fault => Object.keys(fault.files)[0].split('/')[0];

/* what is right in the project: its root, and a level with a document nothing is wrong with */
export const SOUND = {
  '.adp': adp('faul0000', 'Faults', 'structure-solution', [
    'id: fine0000, folder: fine',
    ...FAULTS.map(
      fault => `id: ${/^id: (\S+)/.exec(fault.files[folderOf(fault) + '/.adp'])[1]}, folder: ${folderOf(fault)}`,
    ),
  ]),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'fine/.adp': level('fine0000', 'Fine', [`id: read0000, file: readme.md, name: "Read me", ${MD}`]),
  'fine/readme.md': '# Nothing is wrong here\n',
};
/* a file nothing is wrong with, and the item it is */
export const FINE = { path: 'fine/readme.md', itemId: 'read0000', name: 'Read me' };

/* Writes files into a folder, taking away each that is given as null. */
export async function writeInto(folder, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(folder, ...path.split('/'));
    if (content === null) {
      await rm(file, { force: true });
    } else {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, content);
    }
  }
}
/* writes the project with every error into a folder */
export async function make(folder) {
  await writeInto(folder, SOUND);
  for (const fault of FAULTS) {
    await writeInto(folder, fault.files);
  }
}
/* repairs one error, as somebody does in an editor or a terminal */
export const repair = (folder, fault) => writeInto(folder, fault.repair);

/* run as a program, and not as a part of a test that was bundled with it */
if (basename(process.argv[1] ?? '') === 'make.mjs') {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node test/errors/make.mjs <folder>');
    process.exit(2);
  }
  await make(folder);
  for (const fault of FAULTS) {
    console.log(`${fault.code.padEnd(20)} ${fault.touches.join(', ')}`);
  }
}
