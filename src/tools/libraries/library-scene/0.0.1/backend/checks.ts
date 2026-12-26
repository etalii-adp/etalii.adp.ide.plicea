/* What is wrong in the file of a scene tool, checked on the service whenever the file changes, or a file it names
   does: the mistakes of a USD layer on the lines they are written in (usd/findings.ts), and those of a glTF asset
   (gltf/findings.ts), with the files each refers to looked for beside it. Of a .glb file the service hands the start
   alone, a megabyte at most: its JSON is read where it is all there, and the size of its binary buffer from the head of
   the chunk. */
import type { Finding, FindingChecks } from '../../../../../core/platform/service/statement';
import { assetFindings } from '../gltf/asset-findings';
import { gltfFindings } from '../gltf/findings';
import type { GltfBeside, GltfFinding } from '../gltf/places-of';
import { gltfOf } from '../gltf/read';
import { usdFindings } from '../usd/findings';

type File = Parameters<FindingChecks>[0];
/* whether a file is there, as text or as bytes */
const has =
  (file: File) =>
  async (path: string): Promise<boolean> =>
    (await file.besideBytes?.(path)) !== undefined || (await file.beside?.(path)) !== undefined;
const looks = (file: File): boolean => !!file.beside || !!file.besideBytes;

export const usdChecks: FindingChecks = async file =>
  (
    await usdFindings(file.text, looks(file) ? { has: has(file), text: async path => file.beside?.(path) } : undefined)
  ).map(({ severity, message, line, column }): Finding => ({ severity, message, line, column }));

const said = (found: readonly GltfFinding[]): Finding[] =>
  found.map(({ severity, message, line, column }) => ({
    severity,
    message,
    ...(line === undefined ? {} : { line }),
    ...(column === undefined ? {} : { column }),
  }));
const besideOf = (file: File): GltfBeside | undefined => (looks(file) ? { has: has(file) } : undefined);

export const gltfChecks: FindingChecks = async file => said(await gltfFindings(file.text, besideOf(file)));

const MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
export const glbChecks: FindingChecks = file => {
  const start = file.start;
  if (!start?.length) {
    return [];
  }
  const view = new DataView(start.buffer, start.byteOffset, start.byteLength);
  if (start.length < 20 || view.getUint32(0, true) !== MAGIC) {
    return [{ severity: 'error', message: 'This is no GLB file: it does not start with "glTF"' }];
  }
  if (view.getUint32(4, true) !== 2) {
    return [
      { severity: 'error', message: `This GLB file is of version ${view.getUint32(4, true)}: only glTF 2.0 is read` },
    ];
  }
  const size = view.getUint32(12, true);
  if (view.getUint32(16, true) !== JSON_CHUNK) {
    return [{ severity: 'error', message: 'The first chunk of a GLB file is its JSON, and this one has another' }];
  }
  if (20 + size > start.length) {
    /* its JSON is longer than what is checked here: nothing is said of it */
    return [];
  }
  try {
    const json = gltfOf(new TextDecoder().decode(start.subarray(20, 20 + size)));
    const next = 20 + size + ((4 - (size % 4)) % 4);
    const bin = next + 8 <= start.length ? view.getUint32(next, true) : Math.max(0, view.getUint32(8, true) - next - 8);
    return said(assetFindings(json, true, view.getUint32(8, true) > next ? bin : 0));
  } catch (error) {
    return [
      {
        severity: 'error',
        message: `The JSON of the GLB file cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      },
    ];
  }
};
