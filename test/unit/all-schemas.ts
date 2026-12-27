/* The one schema that holds the settings schema of every tool of src/tools/adp-users and the sets gathered with it, made
   from the separate files: an .adp file is checked with the schema of the kind it names. No committed file names
   every tool (etalii.adp spec 110), so the tests that want them all make it here. */
import { nth, present } from '../../src/core/platform/present';
import { readFileSync, readdirSync } from 'node:fs';
import { versionOf } from '../../scripts/tool-needs.mjs';
import { kinds as kindsOf } from '../../src/core/service/common/catalogue/kinds';

const KINDS = kindsOf();

const BASE = 'https://plicea.net/tools/adp/';
const SETTINGS = 'settings-schema.json';
const SETS = [
  'src/tools/adp-users',
  'src/tools/libraries',
  'src/tools/languages',
  'src/tools/external/github',
  'src/tools/external',
];

type Kind = (typeof KINDS)[number];
const folderOf = (kind: Kind): string =>
  present(kind.type, 'kind.type').slice('adp/'.length, present(kind.type, 'kind.type').indexOf('@'));
const homeOf = (folder: string): string => SETS.find(set => readdirSync(set).includes(folder)) ?? nth(SETS, 0);
const read = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;

/* the schema, as text; its $defs hold the common parts and every tool's schema as they are */
export function allSchemas(): string {
  const all = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `${BASE}tools-settings-all-schemas.json`,
    title: 'The settings of every tool',
    description:
      'Every settings schema of the tools in one: an .adp file is checked with the settings schema of the kind it names. It is made from the separate files, which are under $defs as they are.',
    type: 'object',
    properties: { kind: { enum: KINDS.map(kind => kind.type) } },
    required: ['kind'],
    allOf: KINDS.map(kind => ({
      if: { properties: { kind: { const: kind.type } } },
      then: { $ref: `${folderOf(kind)}/${SETTINGS}` },
    })),
    $defs: {
      common: read('src/tools/tools-settings-common-schema.json'),
      ...Object.fromEntries(
        KINDS.map(kind => [
          folderOf(kind),
          read(
            `${homeOf(folderOf(kind))}/${folderOf(kind)}/${versionOf(`${homeOf(folderOf(kind))}/${folderOf(kind)}`)}/${SETTINGS}`,
          ),
        ]),
      ),
    },
  };
  return JSON.stringify(all, null, 2) + '\n';
}
