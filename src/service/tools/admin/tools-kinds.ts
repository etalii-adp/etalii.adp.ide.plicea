/* Every tool of the administration portal as its catalogue has it (spec 101): each from its own folder, as the tools
   of the user portal are under src/client/tools/adp. The catalogue of the user portal holds none of them. */
import type { ToolKind } from '../../../client/tools/kind';
import { kind as portal } from './admin-portal/disk/tools-kind';
import { kind as repository } from './admin-repository/disk/tools-kind';
import { kind as user } from './admin-user/disk/tools-kind';
import { kind as users } from './admin-users/disk/tools-kind';
import { kind as workspace } from './admin-workspace/disk/tools-kind';

export const KINDS: readonly ToolKind[] = [portal, users, user, workspace, repository];
