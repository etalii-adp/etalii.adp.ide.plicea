/* Reads how a Python program is composed: the Python of the computer makes the form of its source (parser.ts), and the
   program is followed from where it begins without running any of it. */
import type { ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import {
  analysisOfItem,
  sourcesOf,
  type Analysis,
  type Words,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { NO_PYTHON, settledFor } from '../../../../libraries/library-python/0.0.1/public';
import { tool } from '../tool';
import { frameworks } from './frameworks';
import { PARSER } from './parser';
import { isSource, LOOKED, programOf, type Answered } from './program';

const WORDS: Words = { between: '.', frameworks, fieldsByName: true };
/* how long reading the source may take */
const READ_MS = 60_000;

/** Reads the source of an item. */
export async function readSource(
  host: ToolServiceHost,
  where: { readonly root: string; readonly file: string },
): Promise<Analysis> {
  const { io, command, within } = await settledFor(host, tool);
  if (!command) {
    throw new Error(NO_PYTHON);
  }
  const sources = await sourcesOf(io.files, where, LOOKED);
  const source = sources.files.filter(one => isSource(one.path));
  const ran = await io.run(command, ['-I', '-c', PARSER], {
    root: where.root,
    timeoutMs: READ_MS,
    input: JSON.stringify(source),
    ...within,
  });
  if (ran.code !== 0) {
    throw new Error(`Python did not read the source: ${ran.err.trim().split(/\r?\n/).at(-1) ?? ''}`);
  }
  const program = programOf(JSON.parse(ran.out) as Answered, sources.files);
  return analysisOfItem(sources, program, WORDS);
}
