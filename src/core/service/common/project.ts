/* What the program and the code that writes given elements as files share of a kind. */
import type { Kind } from '../../storage/gen/adp/storage/v1/catalogue_pb';
import type { FolderForm } from '../../../tools/disk';
import { folderFormOf } from '../../disk/folder';

/* the folder form of a kind whose document is written to the files of its folder, its .adp among them (a web page);
   none for any other kind */
export const folderOf = (kind: Kind): FolderForm<unknown> | undefined => folderFormOf(kind.type);
