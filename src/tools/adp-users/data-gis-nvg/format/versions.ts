/* The versions of NVG the tool holds a schema of (etalii.adp spec 117, FR-009, FR-018): each with its namespace and the
   set of schema files its documents are checked against by library-xsd. Only 2.0.2 for now (Peter, 2026-12-14). */
import type { SchemaSet } from '../../library-xsd/public';
import { FILES } from './schemas/2.0.2/files';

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
export const NEWEST = VERSIONS[VERSIONS.length - 1]!;
export const versionOf = (version: string | undefined): NvgVersion | undefined =>
  VERSIONS.find(one => one.version === version);
/* The version a document is checked against (FR-018): the one its entry says, else the one it declares where that is
   held, else the newest held. */
export const versionFor = (entry: string | undefined, declared: string | undefined): NvgVersion =>
  versionOf(entry) ?? versionOf(declared) ?? NEWEST;
