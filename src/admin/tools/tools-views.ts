/* The view of every tool of the administration portal: what the document area draws an item of a kind with, each from
   the folder of its tool, as src/tools/adp/tools-views.ts gathers those of the user portal. A kind that is not named
   here opens in no tool: a level shows as the table of what it holds and as the text of its .adp, and a level that is
   named here has a table of its own in the place of that one, or a way more to show in beside the two. */
import type { KeptView, Tool } from '../../common/ide/tools/shared';
import type { DocMode } from '../../common/ide/types';
import * as repository from './admin-repository/tools-view';
import * as user from './admin-user/tools-view';
import * as users from './admin-users/tools-view';
import * as workspace from './admin-workspace/tools-view';

interface Shows {
  view: Tool;
  shows: readonly Exclude<DocMode, 'editor'>[];
  kept?: KeptView<any>;
  ownText?: boolean;
  textFile?: string;
}

/* what the folder of a tool says of how it shows; a level names its table alone, as it shows as that and as Text */
const level = (view: Tool): Shows => ({ view, shows: [] });

const VIEWS: Record<string, Shows> = {
  'admin-users': level(users.view),
  'admin-user': user,
  'admin-workspace': level(workspace.view),
  'admin-repository': repository,
};

const of = (kind: string): Shows | undefined => (Object.hasOwn(VIEWS, kind) ? VIEWS[kind] : undefined);
export const viewOf = (kind: string): Tool | undefined => of(kind)?.view;
export const showsOf = (kind: string): Shows['shows'] => of(kind)?.shows ?? [];
export const keptOf = (kind: string): Shows['kept'] => of(kind)?.kept;
export const ownTextOf = (kind: string): boolean => !!of(kind)?.ownText;
export const textFileOf = (kind: string): string | undefined => of(kind)?.textFile;
