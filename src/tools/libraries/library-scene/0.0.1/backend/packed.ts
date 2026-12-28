/* What the service of the tool that shows binary USD files is made of: what is wrong in a crate file or a package,
   checked whenever the file changes, what the agent a person set reads of one, and how one is shared by a
   collaboration (spec 102). A binary USD file is looked at and not changed, so the agent has functions that read and
   none that change, and a guest sees the file where it is small enough to be sent. Nothing here reads a disk. */
import type {
  AgentForm,
  AgentFunction,
  AgentFunctionMeta,
  AgentParameter,
} from '../../../../../core/platform/service/agent';
import { agentFunction as fn, textArg, withMeta } from '../../../../../core/platform/service/agent-kit';
import { bytesOf, isBase64 } from '../../../../../core/platform/texts/base64';
import type { Finding, FindingChecks } from '../../../../../core/platform/service/statement';
import type { SharedForm } from '../../../../ide/ide-collaboration/0.0.1/public';
import { isCrate, isPackage, readPacked, type Packed, type PackedPrim } from '../usd/packed';
import { binarySharing, MOST_SHARED } from './sharing';

/* ---- checks ---- */

/* the most of a file the service hands a check */
const START = 1024 * 1024;
/** What is wrong in a .usdc, .usdz or .usd file. The service hands the start of the file alone, a megabyte at most: a
    file that is longer is said to be a USD file or not, and its layer is not read. */
export const packedChecks: FindingChecks = file => {
  const start = file.start;
  if (!start?.length) {
    return [];
  }
  const text = !isCrate(start) && !isPackage(start);
  if (text && !new TextDecoder().decode(start.subarray(0, 64)).trimStart().startsWith('#usda')) {
    return [
      {
        severity: 'error',
        message:
          'This is no USD file: it is no crate file (PXR-USDC), no package (a zip archive) and no text layer (#usda)',
      },
    ];
  }
  if (start.length >= START) {
    return [];
  }
  const read = readPacked(start);
  return [
    ...(read.unreadable ? [{ severity: 'error' as const, message: read.unreadable }] : []),
    ...read.findings
      .filter(one => !read.unreadable || !read.unreadable.includes(one.message))
      .map(({ severity, message, line, column }): Finding => ({
        severity,
        message,
        ...(line === undefined ? {} : { line }),
        ...(column === undefined ? {} : { column }),
      })),
  ];
};

/* ---- the agent ---- */

const FORMS: Readonly<Record<Packed['form'], string>> = {
  crate: 'a crate file, the binary form of a layer',
  package: 'a package (.usdz), a layer with the files it uses in one archive',
  text: 'a text layer',
};
const MOST_LINES = 400;
const primLine = (prim: PackedPrim): string => {
  const moving = prim.attributes.filter(one => one.samples > 0).length;
  const bound = prim.attributes.find(one => one.name === 'material:binding')?.said;
  return `${'  '.repeat(prim.depth)}- ${prim.path} (${prim.type || 'no type'})${bound ? `: material ${bound}` : ''}${moving ? `${bound ? ';' : ':'} moves over time` : ''}`;
};
function describe(packed: Packed): string {
  if (packed.unreadable) {
    return `A USD file that cannot be read: ${packed.unreadable}`;
  }
  const lines = [
    `A USD scene in ${FORMS[packed.form]}. It is read here and not changed.${packed.said.map(([label, value]) => ` ${label}: ${value}.`).join('')}`,
    'Prims, by their paths:',
    ...packed.prims.slice(0, MOST_LINES).map(primLine),
    ...(packed.prims.length > MOST_LINES ? [`(${packed.prims.length - MOST_LINES} more prims are not listed)`] : []),
  ];
  if (packed.entries.length) {
    lines.push('Files of the package:', ...packed.entries.map(entry => `- ${entry.name} (${entry.size} bytes)`));
  }
  if (packed.findings.length) {
    lines.push('What is wrong in the file:', ...packed.findings.slice(0, 20).map(one => `- ${one.message}`));
  }
  return lines.join('\n');
}
const PRIM: AgentParameter = {
  type: 'string',
  description: 'A prim, by its path as read_scene lists it, as /Cabinet/Door.',
};
const functions: Array<AgentFunction<Packed>> = [
  fn(
    'read_scene',
    'Reads the scene: what kind of USD file it is, what its layer says of itself, every prim by its path with its type, and the files of a package.',
    {},
    [],
    doc => ({ said: describe(doc) }),
  ),
  fn(
    'read_prim',
    'Reads one prim: its type and every property it holds, with its value in a few words or how many time samples it has.',
    { prim: PRIM },
    ['prim'],
    (doc, args) => {
      const prim = doc.prims.find(one => one.path === textArg(args, 'prim'));
      if (!prim) {
        throw new Error(`The scene has no prim "${textArg(args, 'prim')}".`);
      }
      return {
        said: [
          `${prim.path} (${prim.type || 'no type'})`,
          ...prim.attributes.map(
            one =>
              `- ${one.type} ${one.name}${one.samples ? `: ${one.samples} time samples` : one.said ? ` = ${one.said}` : ''}`,
          ),
        ].join('\n'),
      };
    },
  ),
];
const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  read_scene: { title: 'Read the scene', effect: { does: 'reads', repeatable: true } },
  read_prim: { title: 'Read a prim and its properties', effect: { does: 'reads', repeatable: true } },
};
function packedOf(source: string): Packed {
  try {
    return readPacked(bytesOf(source));
  } catch {
    return readPacked(new Uint8Array());
  }
}
/** What the agent reads of a binary USD file. It changes nothing of it: what it writes is the file as it was. */
export const packedAgent: AgentForm<Packed> = {
  name: 'usd_binary_scene',
  about:
    'A binary USD scene is a crate file (.usdc) or a package (.usdz) of Universal Scene Description: prims in a tree, each named by its path as /Cabinet/Door, with a type (Xform for a group, Mesh, Material, Camera, lights) and properties. It is read here and cannot be changed: to change a scene, it is kept as a text layer (.usda). Read it with read_scene first.',
  read: packedOf,
  write: (_doc, was) => was ?? '',
  describe,
  functions: withMeta(functions, meta),
};

/* ---- sharing ---- */

const isScene = (text: string): boolean => {
  if (text === '') {
    return true;
  }
  if (text.length > MOST_SHARED || !isBase64(text)) {
    return false;
  }
  const bytes = bytesOf(text);
  return (
    isCrate(bytes) ||
    isPackage(bytes) ||
    new TextDecoder().decode(bytes.subarray(0, 64)).trimStart().startsWith('#usda')
  );
};
/** How a binary USD file is shared: whole where a message of a collaboration carries it, and not at all where it is
    larger, since nothing of a crate file can be sent without the rest. */
export const packedSharing = (kind: string, fileKind: string): SharedForm =>
  binarySharing({
    kind,
    fileKind,
    called: 'USD scene',
    is: isScene,
    sent: text => (text.length <= MOST_SHARED ? text : ''),
    whole: text => text,
    bytes: () => [],
    unread: 'The scene cannot be read.',
  });
