/* The versions of NVG the tool holds a schema of (etalii.adp spec 117, FR-009, FR-018): each with its namespace and the
   set of schema files its documents are checked against by library-xsd. Only 2.0.2 for now (Peter, 2026-12-14). */
import type { SchemaSet } from '../../../../libraries/library-xsd/0.0.1/public';
import { FILES } from './schemas/2.0.2/files';
import { VERSION_NAMES } from './version-names';
import { present } from '../../../../../core/platform/present';

export interface NvgVersion {
  readonly version: string;
  readonly namespace: string;
  readonly schemas: SchemaSet;
}
export const VERSIONS: readonly NvgVersion[] = [
  {
    version: '2.0.2',
    namespace: 'https://tide.act.nato.int/schemas/2012/10/nvg',
    schemas: { id: 'nvg-2.0.2', entry: 'nvg.2.0.xsd', files: FILES },
  },
];
/* the newest version held */
export const NEWEST = present(VERSIONS[VERSIONS.length - 1], 'VERSIONS[VERSIONS.length - 1]');
export const versionOf = (version: string | undefined): NvgVersion | undefined =>
  VERSIONS.find(one => one.version === version);
/* The version a document is checked against (FR-018): the one its entry says, which overrides the tool's setting
   (Settings > Tools, NVG version), else the one that setting says where a level sets it, else the one the file declares
   where that is held, else the newest held. */
export const versionFor = (
  entry: string | undefined,
  declared: string | undefined,
  setting?: string | undefined,
): NvgVersion => versionOf(entry) ?? versionOf(setting) ?? versionOf(declared) ?? NEWEST;
/* every version held has its name in what the pages offer, and nothing else does */
if (VERSIONS.map(one => one.version).join() !== VERSION_NAMES.join()) {
  throw new Error('The versions of NVG held and their names differ.');
}
