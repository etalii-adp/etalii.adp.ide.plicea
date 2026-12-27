/* Refreshes, or with --check compares, the copies of the JSON Schemas of ADP's languages this tool holds files to
   (etalii.adp spec 126, FR-040): the schemas of DISL, DID, DESL, DED and FBL as etalii.adp publishes them, taken byte
   for byte from a git object of the clone of etalii.adp beside this repository (`../etalii.adp`, or the folder
   ETALII_ADP names), and never edited here. PROVENANCE.md records the repository, the commit, each path and its
   SHA-256.

     node src/tools/languages/language-adp-specifications/0.0.1/schemas/refresh.mjs [<git ref>]
     node src/tools/languages/language-adp-specifications/0.0.1/schemas/refresh.mjs --check

   Without a ref the copies are taken from origin/develop of the clone. --check reads no other repository: it compares
   each copy with the SHA-256 the record holds, and exits with 1 where one differs or is not recorded. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { programOf } from '../../../../../../scripts/programs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPOSITORY = 'https://github.com/etalii-adp/etalii.adp';
const LANGUAGES = ['disl', 'did', 'desl', 'ded', 'fbl'];
const fileOf = language => `${language}.schema.json`;
const pathOf = language => `specifications/${language}/${fileOf(language)}`;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const RECORD = join(HERE, 'PROVENANCE.md');

if (process.argv.includes('--check')) {
  const record = readFileSync(RECORD, 'utf8');
  const recorded = new Map(
    [...record.matchAll(/^\| `([^`]+)` \| `[^`]+` \| `([0-9a-f]{64})` \|$/gm)].map(row => [row[1], row[2]]),
  );
  const copies = readdirSync(HERE)
    .filter(name => name.endsWith('.schema.json'))
    .sort((one, other) => one.localeCompare(other));
  const wrong = [
    ...LANGUAGES.map(fileOf)
      .filter(file => !copies.includes(file))
      .map(file => `${file} is not here`),
    ...copies.flatMap(file => {
      const said = recorded.get(file);
      const is = sha256(readFileSync(join(HERE, file)));
      return said === is ? [] : [`${file} is ${is}, and PROVENANCE.md ${said ? `says ${said}` : 'does not record it'}`];
    }),
  ];
  for (const line of wrong) {
    console.error(line);
  }
  console.log(
    wrong.length ? 'The copies of the schemas differ from their record.' : `${copies.length} schemas are as recorded.`,
  );
  process.exit(wrong.length ? 1 : 0);
}

const clone = process.env.ETALII_ADP ?? join(HERE, '..', '..', '..', '..', '..', '..', '..', 'etalii.adp');
const ref = process.argv[2] ?? 'origin/develop';
const { command } = programOf('git');
const git = (...args) => execFileSync(command, ['-C', clone, ...args], { maxBuffer: 64 * 1024 * 1024 });
const commit = git('rev-parse', `${ref}^{commit}`).toString().trim();
const rows = LANGUAGES.map(language => {
  const bytes = git('cat-file', 'blob', `${commit}:${pathOf(language)}`);
  writeFileSync(join(HERE, fileOf(language)), bytes);
  const { $id } = JSON.parse(bytes.toString('utf8'));
  return { file: fileOf(language), path: pathOf(language), id: $id, sha: sha256(bytes) };
});
writeFileSync(
  RECORD,
  `# Provenance of the schemas of ADP's languages

The JSON Schemas of DISL, DID, DESL, DED and FBL, taken unchanged from the specifications of ADP (etalii.adp spec 126, FR-040). They are copies: a correction goes to etalii.adp and arrives here with a newer copy, made by \`refresh.mjs\` beside this file, which also checks them (\`--check\`).

| | |
| --- | --- |
| Repository | ${REPOSITORY} |
| Commit | \`${commit}\` |
| Licence | Apache-2.0, as the repository's \`LICENSE\` says |

| File | Path in the repository | SHA-256 |
| --- | --- | --- |
${rows.map(row => `| \`${row.file}\` | \`${row.path}\` | \`${row.sha}\` |`).join('\n')}

| File | Published as |
| --- | --- |
${rows.map(row => `| \`${row.file}\` | ${row.id} |`).join('\n')}
`,
);
console.log(`${rows.length} schemas copied from ${commit}.`);
