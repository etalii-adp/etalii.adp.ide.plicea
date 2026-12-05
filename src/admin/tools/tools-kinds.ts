/* Every tool of the administration portal as its catalogue has it (spec 101): each from its own folder, as the tools
   of the user portal are under src/tools/adp. The catalogue of the user portal holds none of them. */
import type { ToolKind } from '../../tools/kind';
import { kind as portal } from './admin-portal/tools-kind';
import { kind as repository } from './admin-repository/tools-kind';
import { kind as user } from './admin-user/tools-kind';
import { kind as users } from './admin-users/tools-kind';
import { kind as workspace } from './admin-workspace/tools-kind';

export const KINDS: readonly ToolKind[] = [portal, users, user, workspace, repository];
