/* What reading the folders of a project again (refresh.ts) asks of the project (project.ts). */
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import type { Held, Node } from '../nodes';
import type { FileChecks } from './file-checks';

/** What a refresh reads and changes of its project (project.ts). */
export interface Refreshed {
  readonly root: Node;
  readonly checks: FileChecks;
  /* the ids there were before: an element of one of them that is at another path afterwards was renamed or moved, and
     whoever has it open holds its file as it was */
  readonly known: ReadonlySet<string>;
  /* the ids of the files that were there and are gone, and the elements that are to be checked again */
  readonly left: Set<string>;
  readonly rekeyed: Set<Node>;
  /* true once the files of the project were looked at, or are being */
  scanned: () => boolean;
  node: (id: string) => Node | undefined;
  at: (path: string) => Node | undefined;
  kind: (node: Node) => Kind | undefined;
  calledOf: (node: Node) => string;
  isLink: (node: Node) => boolean;
  isLevel: (node: Node) => boolean;
  /* true for an element kept as the files of its folder (a web page) */
  paged: (node: Node) => boolean;
  heldOf: (node: Node) => Promise<Held | undefined>;
  read: (node: Node, was: Held) => Promise<Held>;
  /* the size and the moment of the files a level has beside its elements */
  beside: (node: Node) => Promise<string>;
  follow: (link: Node) => Promise<void>;
  unlinked: (node: Node) => void;
  forget: (node: Node) => void;
  make: (node: Node) => Promise<unknown>;
}
