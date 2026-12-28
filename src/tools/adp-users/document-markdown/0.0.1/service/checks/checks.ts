/* What is wrong in a Markdown document: a picture or a link that leads to a file the project does not have. */
import type { Nodes } from 'mdast';
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { missingBeside } from '../../../../../../core/platform/service/checking';
import { stated } from '../../../../../../core/platform/fields';
import { treeOf } from '../../format/tree';

/* every node of a tree */
const nodesOf = (node: Nodes): Nodes[] => [node, ...('children' in node ? node.children.flatMap(nodesOf) : [])];

export const checks: FindingChecks = async ({ text, beside, besideBytes }) => {
  const found: Finding[] = [];
  for (const node of nodesOf(treeOf(text))) {
    if (node.type !== 'link' && node.type !== 'image' && node.type !== 'definition') {
      continue;
    }
    const gone = await missingBeside(node.url, { beside, besideBytes });
    if (gone !== undefined) {
      const message = `the ${node.type === 'image' ? 'picture' : 'link'} leads to ${gone}, which is not in the project`;
      const { line, column } = node.position?.start ?? {};
      found.push(stated({ severity: 'warning' as const, message, line, column }));
    }
  }
  return found;
};
