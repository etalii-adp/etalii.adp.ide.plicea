/* What is wrong in a Markdown document: a picture or a link that leads to a file the project does not have. */
import type { Nodes } from 'mdast';
import type { Finding, FindingChecks } from '../../../../../../core/platform/service/statement';
import { missingBeside } from '../../../../../../core/platform/service/checking';
import { stated } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';
import { placesOf } from '../../format/parts';
import { treeOf } from '../../format/tree';

/* every node of a tree */
const nodesOf = (node: Nodes): Nodes[] => [node, ...('children' in node ? node.children.flatMap(nodesOf) : [])];

/* A part that may hold a link that is looked at: a link or a picture with an address that is none of the web, or the
   address of a reference. A part without one is not read, which takes far longer than looking for one. */
const MAY_LEAD = /\]\((?!https?:|mailto:|#)|\]:/i;
/* how long the parts of a large text are read before the program does something else, in milliseconds */
const AT_ONCE = 30;

export const checks: FindingChecks = async ({ text, beside, besideBytes }) => {
  const found: Finding[] = [];
  const places = placesOf(text);
  /* the lines before the part */
  let lines = 0;
  let began = performance.now();
  for (let at = 0; at + 1 < places.length; at++) {
    const part = text.slice(places[at], nth(places, at + 1));
    for (const node of MAY_LEAD.test(part) ? nodesOf(treeOf(part)) : []) {
      if (node.type !== 'link' && node.type !== 'image' && node.type !== 'definition') {
        continue;
      }
      const gone = await missingBeside(node.url, { beside, besideBytes });
      if (gone !== undefined) {
        const message = `the ${node.type === 'image' ? 'picture' : 'link'} leads to ${gone}, which is not in the project`;
        const { line, column } = node.position?.start ?? {};
        const inText = line === undefined ? undefined : line + lines;
        found.push(stated({ severity: 'warning' as const, message, line: inText, column }));
      }
    }
    lines += part.split('\n').length - 1;
    if (performance.now() - began > AT_ONCE) {
      await new Promise(done => setTimeout(done));
      began = performance.now();
    }
  }
  return found;
};
