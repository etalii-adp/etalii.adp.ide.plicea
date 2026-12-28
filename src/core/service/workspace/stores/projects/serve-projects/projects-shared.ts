/* What the parts of the list of projects share. */
import type { DataUser, DataWorkspace } from '../../../admin/data-folder';
import type { DataFolder } from '../../../admin/data-folder-class';

/* ---- the workspaces of who is signed in (spec 101, user story 3): folders of that person's own in the data
     folder. A program without a data folder has none ---- */
export type Held = DataWorkspace & { path: string };

export interface Place {
  data: DataFolder;
  user: DataUser;
  workspaces: Held[];
}
