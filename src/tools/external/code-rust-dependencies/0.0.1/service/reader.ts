/* Reads how a Rust program is composed: from the source alone, following the main of each binary (parser.ts, program.ts),
   without a compiler and without running any of it. */
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  analysisOfItem,
  sourcesOf,
  type Analysis,
  type Words,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { tool } from '../tool';
import { LOOKED, programOf } from './program';

const WORDS: Words = { between: '::' };

/** Reads the source of an item. */
export async function readSource(
  host: ToolServiceHost,
  where: { readonly root: string; readonly file: string },
): Promise<Analysis> {
  const sources = await sourcesOf(host.io(tool).files, where, LOOKED);
  return analysisOfItem(sources, programOf(sources.files), WORDS);
}
