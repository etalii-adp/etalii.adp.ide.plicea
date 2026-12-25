/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient). It is a tool a person
   adds to a Git repository, whichever it is: the project, or a link to another repository (Add Tool in its context menu,
   kept in its .adp under tools), and only there it adds History to the ways the item shows in. */
import { REPOSITORY, type ToolClient } from '../../../../../core/platform/client/statement';
import { view } from './view';

export const tool = {
  adds: [{ kind: REPOSITORY, way: 'history', view, added: 'Git History', guests: true }],
} satisfies ToolClient;
