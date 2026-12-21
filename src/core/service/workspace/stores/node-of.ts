/* An element of a project by its id, once the levels are read where it is not known yet. */
import { Refused } from '../../../storage/backend';
import type { DiskProject } from '../project';
import type { Node } from '../nodes';

/* an element by its id, refused as gone where the project holds none */
export async function nodeOf(disk: DiskProject, id: string): Promise<Node> {
  let node = disk.node(id);
  if (!node) {
    await disk.levelsRead();
    node = disk.node(id);
  }
  if (!node) {
    throw new Refused('gone', 'That item is no longer there.');
  }
  return node;
}
