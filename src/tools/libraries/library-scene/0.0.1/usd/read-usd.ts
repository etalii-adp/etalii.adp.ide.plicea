/* Reads a USD layer, with what is wrong with it. */
import { Failed, type Span, type UsdLayer, type UsdMeta, type UsdPrim, sentence } from './read';
import { Reader } from './usd-reader';

/** A layer from its text. It never throws: what cannot be read is among its findings. */
export function readUsd(text: string): UsdLayer {
  const reader = new Reader(text);
  let version = '';
  const header = /^#usda[ \t]+(\S+)/.exec(text);
  if (header) {
    version = header[1] ?? '';
  } else if (text.trim()) {
    reader.found(
      'error',
      text.startsWith('PXR-USDC') || text.startsWith('PK')
        ? 'This is a binary USD file: only the text form (.usda) is read and changed here'
        : 'The first line of a USD text file is "#usda 1.0"',
      0,
    );
  }
  let metadata: UsdMeta[] = [];
  let metaSpan: Span | undefined;
  reader.skip();
  if (reader.peek() === '(') {
    const from = reader.at;
    try {
      ({ entries: metadata, span: metaSpan } = reader.metadata());
    } catch (error) {
      if (!(error instanceof Failed)) {
        throw error;
      }
      reader.found('error', sentence(error.message), error.at);
      /* on after the metadata, as far as its parentheses can be followed */
      reader.at = from;
      try {
        reader.balanced('(', ')');
      } catch {
        reader.at = text.length;
      }
    }
  }
  const { children } = reader.body('', false, true);
  const byPath = new Map<string, UsdPrim>();
  const twice = (prims: readonly UsdPrim[]): void => {
    for (const prim of prims) {
      if (byPath.has(prim.path) && !prim.inVariant) {
        reader.found(
          'error',
          `Two prims are called "${prim.name}" under the same prim`,
          prim.nameSpan.start,
          prim.path,
        );
      } else if (!byPath.has(prim.path)) {
        byPath.set(prim.path, prim);
      }
      twice(prim.children);
      for (const set of prim.variantSets) {
        for (const variant of set.variants) {
          twice(variant.children);
        }
      }
    }
  };
  twice(children);
  return {
    text,
    version,
    metadata,
    ...(metaSpan ? { metaSpan } : {}),
    prims: children,
    byPath,
    findings: reader.findings,
  };
}

/** Every prim of a layer that is written outside a variant, a parent before its children. */
export function eachPrim(layer: UsdLayer): UsdPrim[] {
  const all: UsdPrim[] = [];
  const walk = (prims: readonly UsdPrim[]): void => {
    for (const prim of prims) {
      all.push(prim);
      walk(prim.children);
    }
  };
  walk(layer.prims);
  return all;
}
export const parentPath = (path: string): string => path.slice(0, path.lastIndexOf('/'));
export const nameOfPath = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
