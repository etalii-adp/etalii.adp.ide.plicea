/* What the tool says of itself to the pages (src/core/client/contract/statement.ts, ToolClient). It is a tool a person
   adds to a folder, a Node.js solution, a Node.js project or a TypeScript file (Add Tool in its context menu, kept in the
   .adp under tools), and only there it adds Dependencies to the ways the item shows in. */
import type { AddedWay, ToolClient } from '../../../../../core/client/contract/statement';
import { kind as area } from '../../../../adp-users/structure-area/0.0.1/public';
import { kind as group } from '../../../../adp-users/structure-group/0.0.1/public';
import { kind as file } from '../../../../adp-users/source-typescript/0.0.1/public';
import { kind as project } from '../../../code-nodejs-project/0.0.1/public';
import { kind as solution } from '../../../code-nodejs-solution/0.0.1/public';
import { view } from './view';

const KINDS = [solution.name, project.name, group.name, area.name, file.name] as const;

export const tool = {
  adds: KINDS.map((kind): AddedWay => ({ kind, way: 'dependencies', view, added: 'TypeScript dependencies' })),
} satisfies ToolClient;
