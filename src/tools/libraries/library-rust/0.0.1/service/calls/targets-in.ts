/* The targets of a crate and its files, found on the disk. */
import type { ToolCallIo } from '../../../../../../core/platform/service/tool-service';
import { type Held, rustFilesIn, joined, fromFolder } from './cargo';
import { type CargoTarget, targetsOf } from '../../targets';

/* the targets of a crate and the files of Rust they are made of, by their paths from its folder */
export async function targetsIn(io: ToolCallIo, held: Held): Promise<{ targets: CargoTarget[]; files: string[] }> {
  const folders = await Promise.all(['src', 'tests'].map(one => rustFilesIn(io, joined(held.folder, one))));
  const files = folders.flat().map(one => fromFolder(held.folder, one));
  return { targets: targetsOf(held.read, files, held.folder), files };
}
