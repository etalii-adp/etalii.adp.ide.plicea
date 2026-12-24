/* Reads how a TypeScript program is composed: its files are parsed here, in the program itself, so that nothing has to
   be on the computer for it, and the program is followed from where it begins without running any of it. */
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  analysisOfItem,
  sourcesOf,
  type Analysis,
  type Words,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { tool } from '../tool';
import { frameworks } from './frameworks';
import { LOOKED, programOf } from './program';

const WORDS: Words = { between: '.', frameworks };

/** Reads the source of an item. */
export async function readSource(
  host: ToolServiceHost,
  where: { readonly root: string; readonly file: string },
): Promise<Analysis> {
  const sources = await sourcesOf(host.io(tool).files, where, LOOKED);
  return analysisOfItem(sources, programOf(sources), WORDS);
}
