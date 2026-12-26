/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient): gathered by tools.mjs. A
   canvas is an item of its own, a .structure.adp file. It is also a tool a person adds to a Node.js project (Add Tool in its
   context menu, kept in its .adp under tools), and only there it adds Canvas to the ways the project shows in, right of
   the project's own, which shows the canvas that is in the folder of the project (Peter, 2026-12-23). */
import type { AddedWay, ToolClient } from '../../../../../core/client/contract/statement';
import { kind as project } from '../../../code-nodejs-project/0.0.1/public';
import { view, shows, thumb, ofProject } from './view';

const adds: readonly AddedWay[] = [
  { kind: project.name, way: 'structure', view: ofProject, added: 'Node.JS Project Structure' },
];

export const tool = { view, shows, thumb, adds } satisfies ToolClient;
