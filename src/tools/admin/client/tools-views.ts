import * as repository from '../admin-repository/client/tools-view';
import * as user from '../admin-user/client/tools-view';
import * as users from '../admin-users/client/tools-view';
import * as workspace from '../admin-workspace/client/tools-view';
import { type DocMode, type KeptView, type Tool } from '../../../client/common/tool/kit';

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
/* the small picture on the card of an item on a canvas: the portal's tools draw none, and the page's own is shown */
export const thumbOf = (_kind: string): undefined => undefined;
